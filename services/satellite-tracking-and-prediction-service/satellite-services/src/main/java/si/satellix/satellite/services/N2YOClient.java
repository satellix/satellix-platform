package si.satellix.satellite.services;

import com.fasterxml.jackson.databind.*;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jsoup.Connection;
import org.jsoup.Jsoup;
import si.satellix.satellite.services.error.N2YOException;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@ApplicationScoped
public class N2YOClient {
    private static final int POSITION_SAMPLES = 300; // max
    private static final int TRAJECTORY_STEP_SECONDS = 10;
    private static final int REQUEST_TIMEOUT_MILLISECONDS = 5000;

    public record GroundPoint(
            BigDecimal latitude,
            BigDecimal longitude
    ) {
    }

    public record Positions(
            OffsetDateTime timestamp,
            GroundPoint current,
            BigDecimal altitude,
            List<GroundPoint> trajectory
    ) {
    }

    private final String baseUrl;
    private final Optional<String> apiKey;
    private final ObjectReader jsonReader;

    @Inject
    public N2YOClient(
            @ConfigProperty(name = "satellix.n2yo.base-url") String baseUrl,
            @ConfigProperty(name = "satellix.n2yo.api-key") Optional<String> apiKey,
            ObjectMapper objectMapper
    ) {
        this.baseUrl = baseUrl;
        this.apiKey = apiKey;
        this.jsonReader = objectMapper.reader()
                .with(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
                .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    }

    public Positions getPositions(int noradId) {
        JsonNode response = getJson("/positions/" + noradId + "/0/0/0/" + POSITION_SAMPLES);
        JsonNode satelliteId = response.path("info").path("satid");
        JsonNode samples = response.path("positions");

        if (!satelliteId.isIntegralNumber() || !satelliteId.canConvertToInt()
                || satelliteId.intValue() != noradId
                || !samples.isArray() || samples.isEmpty() || samples.size() > POSITION_SAMPLES) {
            throw N2YOException.badResponse();
        }

        JsonNode firstSample = samples.get(0);
        long currentEpochSecond = epochSecond(firstSample);
        OffsetDateTime timestamp = toUtc(currentEpochSecond);
        GroundPoint current = groundPoint(firstSample);
        BigDecimal altitudeKm = number(firstSample.path("sataltitude"));

        List<GroundPoint> trajectory = new ArrayList<>();
        for (int seconds = 1; seconds < samples.size(); seconds++) {
            if (seconds % TRAJECTORY_STEP_SECONDS == 0) {
                trajectory.add(groundPoint(samples.get(seconds)));
            }
        }

        return new Positions(timestamp, current, altitudeKm, trajectory);
    }

    private JsonNode getJson(String operationPath) {
        String key = apiKey.filter(val -> !val.isEmpty())
                .orElseThrow(N2YOException::unavailable);

        String body;
        try {
            Connection.Response response = Jsoup.connect(baseUrl + operationPath + "&apiKey=" + key)
                    .header("Accept", "application/json")
                    .timeout(REQUEST_TIMEOUT_MILLISECONDS)
                    .ignoreContentType(true)
                    .ignoreHttpErrors(true)
                    .followRedirects(false)
                    .execute();

            int status = response.statusCode();
            if (status != 200) {
                // #DISCLOSURE:AI
                // tehnicno gledano je AI ker je ista koda kot pri CelesTrakSatCatClient
                try (InputStream errorBody = response.bodyStream()) {
                    if (status == 429 || (status >= 500 && status <= 599)) {
                        throw N2YOException.unavailable();
                    }
                    throw N2YOException.badResponse();
                }
            }

            body = response.readBody();

        } catch (IOException e) {
            throw N2YOException.unavailable();
        }

        try {
            JsonNode json = jsonReader.readTree(body);
            if (json == null || json.isNull() || !json.isObject()) {
                throw N2YOException.badResponse();
            }

            return json;

        } catch (IOException e) {
            throw N2YOException.badResponse();
        }
    }

    private static long epochSecond(JsonNode sample) {
        JsonNode timestamp = sample.path("timestamp");
        if (!timestamp.isIntegralNumber() || !timestamp.canConvertToLong()) {
            throw N2YOException.badResponse();
        }
        return timestamp.longValue();
    }

    // #DISCLOSURE:AI
    // pretvorba v timestamp
    private static OffsetDateTime toUtc(long epochSecond) {
        try {
            OffsetDateTime time = Instant.ofEpochSecond(epochSecond).atOffset(ZoneOffset.UTC);
            if (time.getYear() < 0 || time.getYear() > 9999) {
                throw N2YOException.badResponse();
            }
            return time;
        } catch (DateTimeException e) {
            throw N2YOException.badResponse();
        }
    }

    private static BigDecimal number(JsonNode node) {
        if (!node.isNumber()) {
            throw N2YOException.badResponse();
        }
        return node.decimalValue();
    }

    private static GroundPoint groundPoint(JsonNode sample) {
        BigDecimal latitude = number(sample.path("satlatitude"));
        BigDecimal longitude = number(sample.path("satlongitude"));
        // latitude (zemljepisna sirina) [-9-, 9-] in longitude (visina) [-180, 180]
        if (latitude.abs().compareTo(BigDecimal.valueOf(90)) > 0 || longitude.abs().compareTo(BigDecimal.valueOf(180)) > 0) {
            throw N2YOException.badResponse();
        }
        return new GroundPoint(latitude, longitude);
    }
}
