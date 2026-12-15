package si.satellix.satellite.api;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.Path;
import si.satellix.satellite.api.generated.VisualPassesApi;
import si.satellix.satellite.api.generated.model.VisualPass;
import si.satellix.satellite.api.generated.model.VisualPassesResult;
import si.satellix.satellite.services.N2YOClient;
import si.satellix.satellite.services.SatelliteCatalogService;

import java.math.BigDecimal;
import java.util.List;

@ApplicationScoped
@Path("/satellites/{noradId}/visual-passes")
public class VisualPassResource implements VisualPassesApi {
    private final SatelliteCatalogService satelliteCatalogService;
    private final N2YOClient n2yoClient;

    @Inject
    public VisualPassResource(SatelliteCatalogService satelliteCatalogService, N2YOClient n2yoClient) {
        this.satelliteCatalogService = satelliteCatalogService;
        this.n2yoClient = n2yoClient;
    }

    @Override
    public VisualPassesResult listVisualPasses(
            Double latitude,
            Double longitude,
            Integer noradId,
            BigDecimal altitudeMeters,
            Integer days
    ) {
        satelliteCatalogService.findByNoradId(noradId)
                .orElseThrow(() -> new NotFoundException(
                        "Satellite with norad id " + noradId + " not found")
                );

        List<N2YOClient.Pass> passes = n2yoClient.getPasses(noradId, latitude, longitude, altitudeMeters.doubleValue(), days);

        return new VisualPassesResult(
                passes.stream().map(
                        pass -> new VisualPass(pass.startTime(), pass.endTime(), pass.maxElevationDegrees())
                ).toList()
        );
    }
}
