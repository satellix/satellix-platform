package si.satellix.satellite.api;

import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;

import java.util.UUID;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

@QuarkusTest
public class SatelliteResourceTest {

    private static final int presentSatelliteNoradId = 999998;
    private static final String presentSatelliteName = "Test catalog satellite";
    private static final int notPresentSatelliteNoradId = 999999;

    @Inject
    EntityManager em;

    @Test
    void listSatellitesReturnsIssAndHubble() {
        given()
                .accept("application/json")
                .when()
                .get("/v1/satellites")
                .then()
                .statusCode(200)
                .contentType("application/json")
                .body("items.size()", is(2))
                .body("items.noradId", containsInAnyOrder(25544, 20580))
                .body("offset", is(0))
                .body("totalItems", is(2))
                .body("hasNext", is(false))
                .body("nextOffset", nullValue());
    }

    @Test
    void listSatellitesRejectsNegativeLimit() {
        given()
                .queryParam("limit", -1)
                .when()
                .get("/v1/satellites")
                .then()
                .statusCode(400)
                .contentType("application/problem+json")
                .body("type", is("about:blank"))
                .body("title", is("Bad Request"))
                .body("status", is(400))
                .body("errors.pointer[0]", containsString("limit"));
    }

    @Test
    void listSatellitesRejectsNonNumericOffset() {
        given()
                .queryParam("offset", "prpo")
                .when()
                .get("/v1/satellites")
                .then()
                .statusCode(400)
                .contentType("application/problem+json")
                .body("type", is("about:blank"))
                .body("title", is("Bad Request"))
                .body("status", is(400));
    }

    @Test
    void getSatelliteByIdReturnsSatellite() {
        withImportedCatalog(() ->
                given()
                        .accept("application/json")
                        .pathParam("noradId", presentSatelliteNoradId)
                        .when()
                        .get("/v1/satellites/{noradId}")
                        .then()
                        .statusCode(200)
                        .contentType("application/json")
                        .body("noradId", is(presentSatelliteNoradId))
                        .body("name", is(presentSatelliteName))
                        .body("$", hasEntry(is("owner"), nullValue())) // $ == celoten JSON objekt
        );
    }

    @Test
    void getSatelliteByIdReturnsNotFound() {
        withImportedCatalog(() ->
                given()
                        .accept("application/problem+json")
                        .pathParam("noradId", notPresentSatelliteNoradId)
                        .when()
                        .get("/v1/satellites/{noradId}")
                        .then()
                        .statusCode(404)
                        .contentType("application/problem+json")
                        .body("status", is(404)));
    }

    @Test
    void getSatelliteBeforeFirstImportReturnsServiceUnavailable() {
        given()
                .accept("application/problem+json")
                .pathParam("noradId", presentSatelliteNoradId)
                .when()
                .get("/v1/satellites/{noradId}")
                .then()
                .statusCode(503)
                .contentType("application/problem+json")
                .body("type", is("about:blank"))
                .body("title", is("Service Unavailable"))
                .body("status", is(503));
    }

    // #DISCLOSURE:AI
    // uporabljen za koncept Runnable
    //
    // helper za vse teste ki rabijo da je baza ze populirana (npr. za 404 vs 503 teste, 200, ...)
    private void withImportedCatalog(Runnable testLogic) {
        UUID rowId = UUID.randomUUID();

        QuarkusTransaction.requiringNew().run(() -> {
            em.createNativeQuery("""
                            INSERT INTO satellite (id, norad_id, name)
                            VALUES (?1, ?2, ?3)
                            """)
                    .setParameter(1, rowId)
                    .setParameter(2, presentSatelliteNoradId)
                    .setParameter(3, presentSatelliteName)
                    .executeUpdate();

            em.createNativeQuery("""
                            UPDATE satellite_catalog_sync
                            SET source_modified_at = CURRENT_TIMESTAMP,
                                synced_at = CURRENT_TIMESTAMP
                            WHERE id = 1
                            """)
                    .executeUpdate();
        });

        try {
            testLogic.run();
        } finally {
            // ~rollback
            QuarkusTransaction.requiringNew().run(() -> {
                em.createNativeQuery("""
                                DELETE FROM satellite WHERE id = ?1""")
                        .setParameter(1, rowId)
                        .executeUpdate();

                em.createNativeQuery("""
                                UPDATE satellite_catalog_sync
                                SET source_modified_at = NULL,
                                    synced_at = NULL
                                WHERE id = 1
                                """)
                        .executeUpdate();
            });
        }
    }
}