package si.satellix.satellite.api;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.NotFoundException;
import si.satellix.satellite.api.generated.SatellitesApi;
import si.satellix.satellite.api.generated.model.SatelliteDetail;
import si.satellix.satellite.api.generated.model.SatelliteSummary;
import si.satellix.satellite.api.generated.model.SatellitesPage;
import si.satellix.satellite.services.SatelliteCatalogEntry;
import si.satellix.satellite.services.SatelliteCatalogService;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;

@ApplicationScoped
public class SatelliteResource implements SatellitesApi {
    private final List<SatelliteSummary> satellitesSummaries = List.of(
            new SatelliteSummary(25544, "ISS (ZARYA)"),
            new SatelliteSummary(20580, "HUBBLE")
    );

    private final SatelliteCatalogService satelliteCatalogService;

    @Inject
    public SatelliteResource(SatelliteCatalogService satelliteCatalogService) {
        this.satelliteCatalogService = satelliteCatalogService;
    }


    @Override
    public SatelliteDetail getSatellite(Integer noradId) {
        SatelliteCatalogEntry satellite = satelliteCatalogService.findByNoradId(noradId)
                .orElseThrow(() -> new NotFoundException("Satellite with norad id " + noradId + " not found"));

        return new SatelliteDetail(
                satellite.noradId(),
                satellite.name(),
                satellite.internationalDesignator(),
                satellite.owner(),
                satellite.launchDate(),
                satellite.orbitalPeriodMinutes()
        );
    }

    @Override
    public SatellitesPage listSatellites(Integer noradId, String name, Integer offset, Integer limit, String sort) {
        SatellitesPage page = new SatellitesPage();
        page.setItems(this.satellitesSummaries);
        page.setOffset(0);
        page.setLimit(20);
        page.setTotalItems(this.satellitesSummaries.size());
        page.setHasNext(false);
        page.setNextOffset(null);
        page.setCatalogSyncedAt(OffsetDateTime.now(Clock.systemUTC()));

        return page;
    }
}
