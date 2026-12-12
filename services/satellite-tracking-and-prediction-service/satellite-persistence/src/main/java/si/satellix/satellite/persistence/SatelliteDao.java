package si.satellix.satellite.persistence;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

// Data Access Object
public interface SatelliteDao {
    Optional<SatelliteEntity> findByNoradId(int noradId);

    Optional<Instant> importedSourceModifiedAt();

    boolean replaceSnapshot(Instant sourceModifiedAt, List<SatelliteEntity> incoming);
}
