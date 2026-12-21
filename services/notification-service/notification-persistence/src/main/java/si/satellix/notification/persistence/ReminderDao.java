package si.satellix.notification.persistence;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ReminderDao {
    // shrani opomnik
    void persist(ReminderEntity reminder);

    // pridobi en opomnik
    // v adr003 imam doloceno da je reminder dolocen z parom issuer+userId
    Optional<ReminderEntity> findByIdAndOwner(UUID reminderId, String issuer, String userId);

    record Page(List<ReminderEntity> items, long totalItems) {
    }

    long countByScope(String issuer, String userId, Scope scope);

    // ni optional ker je prazen seznam reminderjev popolnoma valid ne pa nek 503
    Page findPage(String issuer, String userId, Scope scope, int offset, int limit);

    boolean cancelScheduled(UUID reminderId, String issuer, String userId, Instant canceledAt);
}
