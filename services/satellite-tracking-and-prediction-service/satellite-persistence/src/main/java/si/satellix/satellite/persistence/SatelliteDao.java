package si.satellix.satellite.persistence;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

// Data Access Object
public interface SatelliteDao {
    Optional<SatelliteEntity> findByNoradId(int noradId);

    record Page(List<SatelliteEntity> items, long totalItems, Instant syncedAt) {
    }

    Optional<Page> findPage(
            // Integer ker je lahko null
            Integer noradId, String name, int offset,
            int limit, boolean sortByName, boolean descending
    );

    Optional<Instant> importedSourceModifiedAt();

    boolean replaceSnapshot(Instant sourceModifiedAt, List<SatelliteEntity> incoming);
}
