package si.satellix.satellite.api;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.Path;
import si.satellix.satellite.api.generated.TrackingApi;
import si.satellix.satellite.api.generated.model.GeographicPosition;
import si.satellix.satellite.api.generated.model.SatellitePositions;
import si.satellix.satellite.api.generated.model.TrajectoryPoint;
import si.satellix.satellite.services.N2YOClient;
import si.satellix.satellite.services.SatelliteCatalogEntry;
import si.satellix.satellite.services.SatelliteCatalogService;
import si.satellix.satellite.services.error.SatelliteCatalogUnavailableException;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

@ApplicationScoped
@Path("/satellites/{noradId}/positions")
public class TrackingResource implements TrackingApi {
    private final SatelliteCatalogService satelliteCatalogService;
    private final N2YOClient n2yoClient;

    @Inject
    public TrackingResource(SatelliteCatalogService satelliteCatalogService, N2YOClient n2yoClient, N2YOClient n2YOClient) {
        this.satelliteCatalogService = satelliteCatalogService;
        this.n2yoClient = n2yoClient;
    }

    @Override
    public SatellitePositions getSatellitePositions(Integer noradId) {
        satelliteCatalogService.findByNoradId(noradId)
                .orElseThrow(() -> new NotFoundException(
                        "Satellite with norad id " + noradId + " not found")
                );

        N2YOClient.Positions positions = n2yoClient.getPositions(noradId);

        GeographicPosition currentPosition = new GeographicPosition(
                positions.timestamp(),
                positions.current().latitude(),
                positions.current().longitude(),
                positions.altitude()
        );

        return new SatellitePositions(
                noradId,
                currentPosition,
                positions.trajectory().stream().map(groundPoint -> new TrajectoryPoint(
                        groundPoint.latitude(),
                        groundPoint.longitude()
                )).toList()
        );
    }
}
