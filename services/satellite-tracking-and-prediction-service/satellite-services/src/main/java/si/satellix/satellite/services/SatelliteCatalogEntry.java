package si.satellix.satellite.services;

import java.math.BigDecimal;
import java.time.LocalDate;

public record SatelliteCatalogEntry(
        int noradId,
        String name,
        String internationalDesignator,
        String owner,
        LocalDate launchDate,
        BigDecimal orbitalPeriodMinutes
) {
}
