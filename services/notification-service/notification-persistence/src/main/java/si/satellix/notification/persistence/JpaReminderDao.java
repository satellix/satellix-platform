package si.satellix.notification.persistence;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceException;
import org.postgresql.util.PSQLException;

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
    public void lockOwner(String issuer, String userId) {
        // #DISCLOSURE:AI
        // tezava bi lahko bila ko user se nima nobenega reminderja in ne mores samo uporabit PESSIMISTIC_WRITE ker ne
        // mores zagotovo zaklenit necesa kar se ne obstaja
        // https://www.postgresql.org/docs/current/explicit-locking.html#ADVISORY-LOCKS
        em.createNativeQuery("""
                        SELECT 1
                        FROM pg_advisory_xact_lock(
                            hashtext(:issuer),
                            hashtext(:userId)
                        )
                        """)
                .setParameter("issuer", issuer)
                .setParameter("userId", userId)
                .getSingleResult();
    }

    @Override
    public void persist(ReminderEntity reminder) {
        try {
            em.persist(reminder);

            em.flush();
        } catch (PersistenceException e) {
            // basically: ali krsimo pravilo na indeksu ki doloca unikatnost reminderjev za enega uporabnika
            if (isDuplicateActivePass(e)) {
                throw new ReminderDao.DuplicateActivePassException(e);
            }

            throw e;
        }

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
        // TODO daj new String("") če se bo IDE še vedno pritozeval da ne ve kaj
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

    // #DISCLOSURE:AI
    // nadaljevanje zgornjega -> postgres specific exceptioni...
    private static boolean isDuplicateActivePass(Throwable exception) {
        Throwable cause = exception;

        while (cause != null) {
            if (cause instanceof PSQLException sqlException
                    && "23505".equals(sqlException.getSQLState()) // 23505 = unique_violation
                    && sqlException.getServerErrorMessage() != null
                    && "uq_reminder_active_pass".equals(
                    sqlException.getServerErrorMessage().getConstraint()
            )) {
                return true;
            }

            cause = cause.getCause();
        }

        return false;
    }
}
