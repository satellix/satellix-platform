package si.satellix.satellite.persistence;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.TypedQuery;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

@ApplicationScoped
public class JpaSatelliteDao implements SatelliteDao {

    private final EntityManager em;

    @Inject
    public JpaSatelliteDao(EntityManager em) {
        this.em = em;
    }

    @Override
    public Optional<SatelliteEntity> findByNoradId(int noradId) {
        SatelliteEntity satellite = em.createQuery("""
                        SELECT s
                        FROM SatelliteEntity s
                        WHERE s.noradId = :noradId
                        """, SatelliteEntity.class)
                .setParameter("noradId", noradId)
                .getSingleResultOrNull();

        return Optional.ofNullable(satellite);
    }

    @Override
    public Optional<Page> findPage(
            Integer noradId, String name, int offset,
            int limit, boolean sortByName, boolean descending
    ) {
        SatelliteCatalogSyncState syncState = em.find(
                SatelliteCatalogSyncState.class,
                SatelliteCatalogSyncState.CATALOG_ID,
                LockModeType.PESSIMISTIC_READ
        );

        Instant syncedAt = syncState.getSyncedAt();
        if (syncedAt == null) {
            return Optional.empty();
        }

        if (name != null && name.indexOf('\0') >= 0) {
            return Optional.of(new Page(List.of(), 0, syncedAt));
        }

        String fromAndFilters = " FROM SatelliteEntity s WHERE 1 = 1";
        Map<String, Object> parameters = new HashMap<>();

        if (noradId != null) {
            fromAndFilters += " AND s.noradId = :noradId";
            parameters.put("noradId", noradId);
        }

        if (name != null) {
            fromAndFilters += " AND LOCATE(LOWER(:name), LOWER(s.name)) > 0";
            parameters.put("name", name);
        }
        String direction = descending ? "DESC" : "ASC";
        String orderBy = sortByName
                ? "s.name " + direction + ", s.noradId ASC"
                : "s.noradId " + direction;

        TypedQuery<SatelliteEntity> itemsQuery = em.createQuery(
                "SELECT s" + fromAndFilters + " ORDER BY " + orderBy,
                SatelliteEntity.class
        );

        TypedQuery<Long> countQuery = em.createQuery(
                "SELECT COUNT(s)" + fromAndFilters,
                Long.class
        );

        parameters.forEach(itemsQuery::setParameter);
        parameters.forEach(countQuery::setParameter);

        List<SatelliteEntity> items = itemsQuery
                .setFirstResult(offset)
                .setMaxResults(limit)
                .getResultList();

        long totalItems = countQuery.getSingleResult();

        return Optional.of(new Page(items, totalItems, syncedAt));
    }

    @Override
    public Optional<Instant> importedSourceModifiedAt() {
        SatelliteCatalogSyncState syncState = em.find(
                SatelliteCatalogSyncState.class,
                SatelliteCatalogSyncState.CATALOG_ID
        );

        return Optional.ofNullable(syncState.getSourceModifiedAt());
    }

    @Override
    public boolean replaceSnapshot(Instant sourceModifiedAt, List<SatelliteEntity> incoming) {
        SatelliteCatalogSyncState syncState = em.find(
                SatelliteCatalogSyncState.class,
                SatelliteCatalogSyncState.CATALOG_ID,
                /* LockModeType dokumentacija:
                   The lock modes PESSIMISTIC_READ, PESSIMISTIC_WRITE, and PESSIMISTIC_FORCE_INCREMENT
                   are used to immediately obtain long-term database locks.
                 */
                LockModeType.PESSIMISTIC_WRITE
        );

        Instant currentVersion = syncState.getSourceModifiedAt();
        if (currentVersion != null && !sourceModifiedAt.isAfter(currentVersion)) {
            return false;
        }

        // #DISCLOSURE:AI
        // uporabljen za spodnji blok kode ker ne znam toliko tako specifične jave (npr. .collect())
        Map<Integer, SatelliteEntity> existingByNoradId = em.createQuery("""
                        SELECT s FROM SatelliteEntity s
                        """, SatelliteEntity.class)
                .getResultList()
                .stream()
                .collect(Collectors.toMap(SatelliteEntity::getNoradId, Function.identity()));

        for (SatelliteEntity candidate : incoming) {
            SatelliteEntity existing = existingByNoradId.remove(candidate.getNoradId());
            if (existing == null) {
                // insertamo v database ker je remove iz existing mape vrnil null -> torej tega satelita ni v starejsi verziji
                em.persist(candidate);
            } else {
                existing.updateDetailsFrom(candidate);
            }
        }

        // stanje: v existingByNoradId so samo še zapisi ki jih ni v novi verzii kataloga -> so za odstranit
        existingByNoradId.values().forEach(em::remove);
        syncState.markImported(sourceModifiedAt);

        return true;
    }
}
