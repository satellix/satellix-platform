package si.satellix.notification.persistence;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class JpaReminderDao implements ReminderDao {
    private final EntityManager em;

    @Inject
    public JpaReminderDao(EntityManager em) {
        this.em = em;
    }

    @Override
    public void persist(ReminderEntity reminder) {
        em.persist(reminder);
    }

    @Override
    public Optional<ReminderEntity> findByIdAndOwner(UUID reminderId, String issuer, String userId) {
        ReminderEntity reminder = em.createQuery("""
                        SELECT r
                        FROM ReminderEntity r
                        WHERE r.id = :id
                        AND r.issuer = :issuer
                        AND r.userId = :userId
                        """, ReminderEntity.class
                )
                .setParameter("id", reminderId)
                .setParameter("issuer", issuer)
                .setParameter("userId", userId)
                .getSingleResultOrNull();

        return Optional.ofNullable(reminder);
    }

    @Override
    public long countByScope(String issuer, String userId, Scope scope) {
        return em.createQuery("""
                                SELECT COUNT(r)
                                FROM ReminderEntity r
                                WHERE r.issuer = :issuer
                                AND r.userId = :userId
                                AND r.status IN :statuses
                                """,
                        Long.class
                )
                .setParameter("issuer", issuer)
                .setParameter("userId", userId)
                .setParameter("statuses", scope.getStatuses())
                .getSingleResult();
    }

    @Override
    public Page findPage(String issuer, String userId, Scope scope, int offset, int limit) {
        String orderBy = switch (scope) {
            case ACTIVE -> "ORDER BY r.scheduledAt ASC, r.id ASC";
            case HISTORY -> "ORDER BY r.completedAt DESC, r.id ASC";
        };

        List<ReminderEntity> items = em.createQuery("""
                                SELECT r
                                FROM ReminderEntity r
                                WHERE r.issuer = :issuer
                                AND r.userId = :userId
                                AND r.status IN :statuses
                                """ + orderBy,
                        ReminderEntity.class
                ).setParameter("issuer", issuer)
                .setParameter("userId", userId)
                .setParameter("statuses", scope.getStatuses())
                .setFirstResult(offset)
                .setMaxResults(limit)
                .getResultList();

        long totalItems = countByScope(issuer, userId, scope);

        return new Page(items, totalItems);
    }

    @Override
    public boolean cancelScheduled(UUID reminderId, String issuer, String userId, Instant canceledAt) {
        int updated = em.createQuery("""
                        UPDATE ReminderEntity r
                        SET r.status = :canceled,
                        r.completedAt = :canceledAt,
                        r.cancellationReason = :reason
                        WHERE r.id = :reminderId
                        AND r.issuer = :issuer
                        AND r.userId = :userId
                        AND r.status = :scheduled
                        """
                )
                .setParameter("canceled", ReminderEntity.Status.CANCELLED)
                .setParameter("canceledAt", canceledAt)
                .setParameter("reason", ReminderEntity.CancellationReason.USER_REQUESTED)
                .setParameter("reminderId", reminderId)
                .setParameter("issuer", issuer)
                .setParameter("userId", userId)
                .setParameter("scheduled", ReminderEntity.Status.SCHEDULED)
                .executeUpdate();

        return updated == 1;
    }
}
