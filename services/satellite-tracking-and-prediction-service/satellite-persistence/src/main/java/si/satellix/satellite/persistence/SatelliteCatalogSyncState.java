package si.satellix.satellite.persistence;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "satellite_catalog_sync")
public class SatelliteCatalogSyncState {
    // navzven dostopen id (vedno je v tabeli samo en vnost)
    static final int CATALOG_ID = 1;

    @Id
    private int id;

    @Column(name = "source_modified_at")
    private Instant sourceModifiedAt;

    @Column(name = "synced_at")
    private Instant syncedAt;

    // ta konstruktor uporabi Hibernate ORM
    protected SatelliteCatalogSyncState() {
    }

    Instant getSourceModifiedAt() {
        return sourceModifiedAt;
    }

    Instant getSyncedAt() {
        return syncedAt;
    }

    void markImported(Instant sourceModifiedAt) {
        this.sourceModifiedAt = sourceModifiedAt;
        this.syncedAt = Instant.now();
    }
}
