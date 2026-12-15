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
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static si.satellix.satellite.test.SatelliteCatalogFixture.withImportedCatalog;

@QuarkusTest
public class VisualPassResourceTest {

    @Inject
    EntityManager em;

    @Test
    void listVisualPassesReturnsPassesForIss() {
        QuarkusMock.installMockForType(
                new N2YOClient("http://unused.invalid", Optional.empty(), new ObjectMapper()) {
                    @Override
                    public List<Pass> getPasses(
                            int noradId, double latitude, double longitude, double altitude, int days) {
                        OffsetDateTime start = OffsetDateTime.parse("2026-11-07T18:30:00Z");
                        return List.of(
                                new Pass(start, start.plusMinutes(6), BigDecimal.valueOf(45.0)),
                                new Pass(start.plusDays(1), start.plusDays(1).plusMinutes(4), BigDecimal.valueOf(25.0))
                        );
                    }
                },
                N2YOClient.class
        );

        withImportedCatalog(em, 25544, "ISS", () ->
                given()
                        .accept("application/json")
                        .pathParam("noradId", 25544)
                        // Ljubljana
                        .queryParams(
                                "latitude", new BigDecimal("46.056946"),
                                "longitude", new BigDecimal("14.505751")
                        )
                        .when()
                        .get("/v1/satellites/{noradId}/visual-passes")
                        .then()
                        .statusCode(200)
                        .contentType("application/json")
                        .body("passes.size()", is(2))
                        .body("passes.startTime", everyItem(notNullValue()))
                        .body("passes.endTime", everyItem(notNullValue()))
                        .body("passes.maxElevationDegrees", contains(45.0f, 25.0f))
        );
    }

    @Test
    void getVisualPassesReturns404ForMissingSatellite() {
        withImportedCatalog(em, 25544, "ISS", () ->
                given()
                        .accept("application/problem+json")
                        .pathParam("noradId", 99999)
                        .queryParams(
                                "latitude", new BigDecimal("46.056946"),
                                "longitude", new BigDecimal("14.505751")
                        )
                        .when()
                        .get("/v1/satellites/{noradId}/visual-passes")
                        .then()
                        .statusCode(404)
                        .contentType("application/problem+json")
        );
    }

    @Test
    void getVisualPassesRejectsInvalidQueryParameter() {
        given()
                .accept("application/problem+json")
                .pathParam("noradId", 25544)
                .queryParams(
                        "latitude", new BigDecimal("146.056946"),
                        "longitude", new BigDecimal("14.505751")
                )
                .when()
                .get("/v1/satellites/{noradId}/visual-passes")
                .then()
                .statusCode(400)
                .contentType("application/problem+json");
    }
}
