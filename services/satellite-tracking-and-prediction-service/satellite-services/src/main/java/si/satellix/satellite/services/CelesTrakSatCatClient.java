package si.satellix.satellite.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVRecord;
import org.apache.commons.csv.DuplicateHeaderMode;
import org.jsoup.Connection;
import org.jsoup.HttpStatusException;
import org.jsoup.Jsoup;

import java.io.IOException;
import java.io.InputStream;
import java.io.StringReader;
import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.*;

@ApplicationScoped
public class CelesTrakSatCatClient {
    /*
    [{
        "FILE_NAME": "satcat.csv",
        "FILE_SIZE": 6827829,
        "FILE_MTIME": "2026-12-12 08:51:20 UTC"
    }]
     */
    private static final String DIRECTORY_URL = "https://celestrak.org/satcat/jsonDir.php";
    private static final String ACTIVE_SATCAT_URL = "https://celestrak.org/satcat/records.php?GROUP=ACTIVE&ACTIVE=true&FORMAT=CSV";
    // #DISCLOSURE:AI
    private static final DateTimeFormatter FILE_MTIME_FORMATTER =
            DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss 'UTC'", Locale.ROOT)
                    .withResolverStyle(ResolverStyle.STRICT) // zavrni ce ni formati pravi
                    .withZone(ZoneOffset.UTC); // se mi zdi da ne more dobit iz FILE_MTIME polja UTC ven
    /*
        +	Operational
        -	Nonoperational
        P	Partially Operational; Partially fulfilling primary mission or secondary mission(s)
        B	Backup/Standby; Previously operational satellite put into reserve status
        S	Spare; New satellite awaiting full activation
        X	Extended Mission
        D	Decayed/Deorbited
        ?	Unknown
     */
    // filter za res samo aktivne iz seznama "aktivnih"
    private static final Set<String> ACTIVE_STATUSES = Set.of("+", "P", "B", "S", "X");
    private static final Set<String> REQUIRED_HEADERS = Set.of(
            "NORAD_CAT_ID", "OBJECT_NAME", "OBJECT_TYPE", "OPS_STATUS_CODE",
            "OBJECT_ID", "OWNER", "LAUNCH_DATE", "PERIOD"
    );
    private static final CSVFormat SATCAT_CSV_FORMAT = CSVFormat.RFC4180.builder()
            .setHeader()
            .setSkipHeaderRecord(true) // skipaj header vrstico
            .setDuplicateHeaderMode(DuplicateHeaderMode.DISALLOW)
            .setTrim(true)
            .get();

    // branje JSON ali POJO
    private final ObjectMapper objectMapper;

    @Inject
    public CelesTrakSatCatClient(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public Instant latestSourceModifiedAt() throws IOException {
        JsonNode directory = objectMapper.readTree(getText(DIRECTORY_URL));
        if (directory == null || !directory.isArray()) {
            throw new IOException("Expected a JSON array from the SATCAT directory");
        }

        for (JsonNode file : directory) {
            if ("satcat.csv".equals(file.path("FILE_NAME").asText())) {
                try {
                    return Instant.from(FILE_MTIME_FORMATTER.parse(file.path("FILE_MTIME").asText()));
                } catch (DateTimeParseException e) {
                    throw new IOException("Invalid FILE_MTIME for satcat.csv", e);
                }
            }
        }

        throw new IOException("satcat.csv is missing from the SATCAT directory");
    }

    public List<SatelliteCatalogEntry> downloadActiveSatelliteCatalog() throws IOException {
        return parseActiveSatellites(getText(ACTIVE_SATCAT_URL));
    }

    private static List<SatelliteCatalogEntry> parseActiveSatellites(String csv) throws IOException {
        // #DISCLOSURE:AI
        // Morebitna oznaka UTF-8 BOM ne sme postati del prvega imena stolpca.
        String csvContent = csv.startsWith("\uFEFF") ? csv.substring(1) : csv;

        List<SatelliteCatalogEntry> satellites = new ArrayList<>();
        Set<Integer> seenNoradIds = new HashSet<>();

        try (var parser = SATCAT_CSV_FORMAT.parse(new StringReader(csvContent))) {
            if (!new HashSet<>(parser.getHeaderNames()).containsAll(REQUIRED_HEADERS)) {
                throw new IOException("SATCAT CSV is missing required columns");
            }

            for (CSVRecord row : parser) {
                // malformed - vrstica za en satelit ima manj polj kot ostale
                if (!row.isConsistent()) {
                    throw new IOException("Invalid column count in SATCAT row " + row.getRecordNumber());
                }

                // ohrani res samo payloade ne pa tudi R/B (rocket-body) in ostale
                if (!"PAY".equals(row.get("OBJECT_TYPE")) || !ACTIVE_STATUSES.contains(row.get("OPS_STATUS_CODE"))) {
                    continue;
                }

                SatelliteCatalogEntry satellite = toCatalogEntry(row);
                if (!seenNoradIds.add(satellite.noradId())) {
                    // duplikati
                    throw new IOException("Duplicate NORAD ID: " + satellite.noradId());
                }

                satellites.add(satellite);
            }
        } catch (Exception e) {
            throw new IOException(e);
        }

        if (satellites.isEmpty()) {
            throw new IOException("SATCAT CSV contains no active satellites");
        }

        return satellites;
    }

    private static SatelliteCatalogEntry toCatalogEntry(CSVRecord row) throws IOException {
        try {
            int noradId = Integer.parseInt(row.get("NORAD_CAT_ID"));
            String name = row.get("OBJECT_NAME");
            String period = nullIfBlank(row.get("PERIOD"));
            BigDecimal orbitalPeriodMinutes = period == null ? null : new BigDecimal(period);

            if (noradId <= 0 || name.isBlank()) {
                throw new IllegalArgumentException("Expected a positive NORAD ID and a name");
            }
            if (orbitalPeriodMinutes != null && orbitalPeriodMinutes.signum() < 0) {
                throw new IllegalArgumentException("Orbital period must be nonnegative");
            }

            return new SatelliteCatalogEntry(
                    noradId,
                    name,
                    nullIfBlank(row.get("OBJECT_ID")),
                    nullIfBlank(row.get("OWNER")),
                    parseLaunchDate(row.get("LAUNCH_DATE")),
                    orbitalPeriodMinutes
            );
        } catch (IllegalArgumentException | DateTimeException e) {
            throw new IOException("Invalid values in SATCAT row " + row.getRecordNumber(), e);
        }
    }

    // #DISCLOSURE:AI
    private static LocalDate parseLaunchDate(String value) {
        if (value.isBlank()) {
            return null;
        }
        if (value.length() == 10) {
            return LocalDate.parse(value);
        }

        return DateTimeFormatter.ISO_DATE_TIME.parse(value.replace(' ', 'T'), LocalDate::from);
    }

    private static String getText(String url) throws IOException {
        Connection.Response response = Jsoup.connect(url)
                // #DISCLOSURE:AI
                .header("Accept-Encoding", "gzip")
                .timeout(30_000)
                .maxBodySize(0)
                .ignoreContentType(true)
                .ignoreHttpErrors(true)
                .followRedirects(false)
                .execute();

        if (response.statusCode() != 200) {
            try (InputStream errorBody = response.bodyStream()) {
                throw new HttpStatusException("CelesTrak SATCAT request failed", response.statusCode(), url);
            }
        }

        return response.readBody();
    }

    private static String nullIfBlank(String value) {
        return value.isBlank() ? null : value;
    }
}
