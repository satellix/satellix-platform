package si.satellix.satellite.services;

import io.quarkus.scheduler.Scheduled;
import jakarta.inject.Inject;
import org.jboss.logmanager.Level;
import org.jsoup.HttpStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.logging.Logger;

public class SatelliteCatalogDailyImportJob {
    private static final Logger LOG = Logger.getLogger(SatelliteCatalogDailyImportJob.class.getName());

    private final CelesTrakSatCatClient celesTrakSatCatClient;
    private final SatelliteCatalogService satelliteCatalogService;
    private boolean pausedAfterHttpError;

    @Inject
    public SatelliteCatalogDailyImportJob(CelesTrakSatCatClient celesTrakSatCatClient, SatelliteCatalogService satelliteCatalogService) {
        this.celesTrakSatCatClient = celesTrakSatCatClient;
        this.satelliteCatalogService = satelliteCatalogService;
    }

    @Scheduled(
            identity = "satcat-import", // ime joba v schedeulerju
            cron = "${satellix.catalog.cron}",
            timeZone = "UTC",
            concurrentExecution = Scheduled.ConcurrentExecution.SKIP // ne more se zgodit da bi se dva importa naenkrat dogajala
    )
    void importCatalog() {
        if (pausedAfterHttpError) {
            return;
        }

        try {
            Optional<Instant> importedVersion = satelliteCatalogService.importedSourceModifiedAt();
            Instant availableVersion = celesTrakSatCatClient.latestSourceModifiedAt();

            // ce imamo ze katalog in trenutno zadnji katalog na voljo ni novejsi od nasega (ne posodablja se ravno vsako uro)
            if (importedVersion.isPresent() && !availableVersion.isAfter(importedVersion.get())) {
                LOG.log(Level.INFO, "SATCAT version " + availableVersion + " already imported");
                return;
            }

            List<SatelliteCatalogEntry> satellites = celesTrakSatCatClient.downloadActiveSatelliteCatalog();
            if (satelliteCatalogService.publishSnapshot(availableVersion, satellites)) {
                LOG.log(Level.INFO, "SATCAT import complete: " + satellites.size() + " active satellites");
            }

        } catch (HttpStatusException e) {
            pausedAfterHttpError = true;
            LOG.log(Level.ERROR, "SATCAT import paused after HTTP " + e.getStatusCode() + " from " + e.getUrl());
        } catch (Exception e) {
            LOG.log(Level.ERROR, e.getMessage());
        }
    }
}
