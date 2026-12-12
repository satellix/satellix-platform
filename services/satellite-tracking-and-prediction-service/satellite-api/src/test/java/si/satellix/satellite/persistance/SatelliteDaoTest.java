package si.satellix.satellite.persistance;

import io.quarkus.test.TestTransaction;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import si.satellix.satellite.persistence.SatelliteDao;
import si.satellix.satellite.persistence.SatelliteEntity;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
public class SatelliteDaoTest {

    @Inject
    EntityManager em;

    @Inject
    SatelliteDao satelliteDao;

    @Test
    @TestTransaction
    public void findByNoradIdTest() {
        int noradId = 25544;

        em.createNativeQuery("""
                        INSERT INTO satellite (id, norad_id, name)
                        VALUES (?1, ?2, ?3)
                        """)
                .setParameter(1, UUID.randomUUID())
                .setParameter(2, noradId)
                .setParameter(3, "ISS (ZARYA)")
                .executeUpdate();

        SatelliteEntity satellite = satelliteDao.findByNoradId(noradId).orElseThrow();

        assertEquals(noradId, satellite.getNoradId());
        assertEquals("ISS (ZARYA)", satellite.getName());
        assertNull(satellite.getOwner());
    }

    @Test
    @TestTransaction
    void returnsEmptyForUnknownNoradId() {
        assertTrue(satelliteDao.findByNoradId(Integer.MAX_VALUE).isEmpty());
    }
}
