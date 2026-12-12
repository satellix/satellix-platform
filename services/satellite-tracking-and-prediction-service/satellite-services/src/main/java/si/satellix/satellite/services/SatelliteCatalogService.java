package si.satellix.satellite.services;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import si.satellix.satellite.persistence.SatelliteDao;
import si.satellix.satellite.persistence.SatelliteEntity;
import si.satellix.satellite.services.error.SatelliteCatalogUnavailableException;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@ApplicationScoped
public class SatelliteCatalogService {
    private final SatelliteDao satelliteDao;

    @Inject
    public SatelliteCatalogService(SatelliteDao satelliteDao) {
        this.satelliteDao = satelliteDao;
    }

    @Transactional
    public Optional<SatelliteCatalogEntry> findByNoradId(int noradId) {
        // katalog se ni nalozen NE pa da satelit ni najden
        if (satelliteDao.importedSourceModifiedAt().isEmpty()) {
            throw new SatelliteCatalogUnavailableException();
        }

        return satelliteDao.findByNoradId(noradId).map(
                satelliteEntity -> new SatelliteCatalogEntry(
                        satelliteEntity.getNoradId(),
                        satelliteEntity.getName(),
                        satelliteEntity.getInternationalDesignator(),
                        satelliteEntity.getOwner(),
                        satelliteEntity.getLaunchDate(),
                        satelliteEntity.getOrbitalPeriodMinutes()
                )
        );
    }

    @Transactional
    public Optional<Instant> importedSourceModifiedAt() {
        return satelliteDao.importedSourceModifiedAt();
    }

    @Transactional
    public boolean publishSnapshot(Instant sourceModifiedAt, List<SatelliteCatalogEntry> entries) {
        if (entries == null || entries.isEmpty()) {
            throw new IllegalArgumentException("CelesTrak SATCAT snapshot has no active satellites");
        }

        List<SatelliteEntity> satellites = entries.stream()
                .map(entry ->
                        new SatelliteEntity(
                                entry.noradId(), entry.name(), entry.internationalDesignator(),
                                entry.owner(), entry.launchDate(), entry.orbitalPeriodMinutes()
                        )
                )
                .toList();

        return satelliteDao.replaceSnapshot(sourceModifiedAt, satellites);
    }
}
