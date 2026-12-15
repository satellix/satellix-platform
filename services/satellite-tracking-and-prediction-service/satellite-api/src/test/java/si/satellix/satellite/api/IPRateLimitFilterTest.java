package si.satellix.satellite.api;

import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.QuarkusTestProfile;
import io.quarkus.test.junit.TestProfile;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;

import java.util.concurrent.TimeUnit;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static si.satellix.satellite.test.SatelliteCatalogFixture.withImportedCatalog;

@QuarkusTest
@TestProfile(IPRateLimitFilterTest.IsolatedProfile.class)
public class IPRateLimitFilterTest {

    @Inject
    EntityManager em;

    @Test
    void RateLimitExceededAfter21Requests() {
        withImportedCatalog(em, 25544, "ISS", () -> {
            for (int i = 0; i < IPRateLimitFilter.REQUESTS_PER_WINDOW; i++) {
                given()
                        .get("/v1/satellites")
                        .then()
                        .statusCode(200);
            }

            // tam delamo z nano sekundami in je treba spremenit nazaj v sekunde
            int upperWindowLimit = Math.toIntExact(TimeUnit.NANOSECONDS.toSeconds(IPRateLimitFilter.WINDOW_NANOSECONDS));

            given()
                    .get("/v1/satellites")
                    .then()
                    .statusCode(429)
                    .header(
                            "Retry-After",
                            Integer::parseInt,
                            allOf(greaterThan(0), lessThanOrEqualTo(upperWindowLimit))
                    );
        });
    }

    public static final class IsolatedProfile implements QuarkusTestProfile {
    }
}
