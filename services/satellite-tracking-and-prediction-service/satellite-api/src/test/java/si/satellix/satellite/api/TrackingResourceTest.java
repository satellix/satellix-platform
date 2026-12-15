package si.satellix.satellite.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import si.satellix.satellite.services.N2YOClient;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;
import static si.satellix.satellite.test.SatelliteCatalogFixture.withImportedCatalog;

@QuarkusTest
public class TrackingResourceTest {

    @Inject
    EntityManager em;

    @Test
    void getSatellitePositionsReturnsPositionAndTrajectory() {
        // ustvari "fake" CDI bean z overridano metodo da lahko preverimo delovanje
        QuarkusMock.installMockForType(
                new N2YOClient("http://unused.invalid", Optional.empty(), new ObjectMapper()) {
                    @Override
                    public Positions getPositions(int noradId) {
                        return new Positions(
                                OffsetDateTime.parse("2026-11-07T12:00:01Z"),
                                new GroundPoint(BigDecimal.ZERO, BigDecimal.ZERO),
                                BigDecimal.valueOf(418),
                                List.of(
                                        new GroundPoint(BigDecimal.ONE, BigDecimal.ONE),
                                        new GroundPoint(BigDecimal.TWO, BigDecimal.TWO))
                        );
                    }
                },
                N2YOClient.class
        );

        withImportedCatalog(em, 25544, "ISS", () ->
                given()
                        .accept("application/json")
                        .pathParam("noradId", 25544)
                        .when()
                        .get("/v1/satellites/{noradId}/positions")
                        .then()
                        .statusCode(200)
                        .contentType("application/json")
                        .body("noradId", is(25544))
                        .body("currentPosition.timestamp", is("2026-11-07T12:00:01Z"))
                        .body("trajectory.size()", is(2))
        );
    }

    @Test
    void getSatellitePositionsReturns404ForMissingSatellite() {
        // v bazo vstavi 25544 isci pa 99999
        withImportedCatalog(em, 25544, "ISS", () ->
                given()
                        .accept("application/problem+json")
                        .pathParam("noradId", 99999)
                        .when()
                        .get("/v1/satellites/{noradId}/positions")
                        .then()
                        .statusCode(404)
                        .contentType("application/problem+json")
        );
    }

    @Test
    void getSatellitePositionsRejectsInvalidPathParameter() {
        given()
                .accept("application/problem+json")
                .pathParam("noradId", "prpo")
                .when()
                .get("/v1/satellites/{noradId}/positions")
                .then()
                .statusCode(400)
                .contentType("application/problem+json");
    }
}
