package si.satellix.satellite.api;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.NotFoundException;
import si.satellix.satellite.api.generated.SatellitesApi;
import si.satellix.satellite.api.generated.model.SatelliteDetail;
import si.satellix.satellite.api.generated.model.SatelliteSummary;
import si.satellix.satellite.api.generated.model.SatellitesPage;
import si.satellix.satellite.services.SatelliteCatalogEntry;
import si.satellix.satellite.services.SatelliteCatalogService;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@ApplicationScoped
public class SatelliteResource implements SatellitesApi {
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
        boolean sortByName = switch (sort) {
            case "noradId", "-noradId" -> false;
            case "name", "-name" -> true;
            default -> throw new BadRequestException("sort must be one of: noradId, -noradId, name, -name");
        };

        boolean descending = sort.startsWith("-");

        SatelliteCatalogService.Page result = satelliteCatalogService.listSatellites(
                noradId, name, offset, limit, sortByName, descending
        );

        SatellitesPage page = new SatellitesPage();
        page.setItems(result.items().stream()
                .map(satellite -> new SatelliteSummary(satellite.noradId(), satellite.name()))
                .toList()
        );
        page.setOffset(offset);
        page.setLimit(limit);
        page.setTotalItems(result.totalItems());
        page.setHasNext(result.nextOffset() != null);
        page.setNextOffset(result.nextOffset());
        page.setCatalogSyncedAt(OffsetDateTime.ofInstant(result.syncedAt(), ZoneOffset.UTC));

        return page;
    }
}
