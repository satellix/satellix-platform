package si.satellix.satellite.test;

import io.quarkus.narayana.jta.QuarkusTransaction;
import jakarta.persistence.EntityManager;

import java.util.UUID;

public final class SatelliteCatalogFixture {
    private SatelliteCatalogFixture() {
    }

    // #DISCLOSURE:AI
    // uporabljen za koncept Runnable
    public static void withImportedCatalog(
            EntityManager em, int noradId, String name, Runnable testLogic) {
        UUID rowId = UUID.randomUUID();

        // Podatki morajo biti potrjeni, preden jih bere HTTP zahteva.
        QuarkusTransaction.requiringNew().run(() -> {
            em.createNativeQuery("""
                    INSERT INTO satellite (id, norad_id, name)
                    VALUES (?1, ?2, ?3)
                    """)
                    .setParameter(1, rowId)
                    .setParameter(2, noradId)
                    .setParameter(3, name)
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
            QuarkusTransaction.requiringNew().run(() -> {
                em.createNativeQuery("DELETE FROM satellite WHERE id = ?1")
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
