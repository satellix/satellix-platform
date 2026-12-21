package si.satellix.notification.persistence;

import java.util.Set;

public enum Scope {
    ACTIVE(
            ReminderEntity.Status.SCHEDULED,
            ReminderEntity.Status.PROCESSING
    ),
    HISTORY(
            ReminderEntity.Status.SENT,
            ReminderEntity.Status.CANCELLED,
            ReminderEntity.Status.EXPIRED,
            ReminderEntity.Status.FAILED
    );

    private final Set<ReminderEntity.Status> statuses;

    Scope(ReminderEntity.Status... statuses) {
        this.statuses = Set.of(statuses);
    }

    public Set<ReminderEntity.Status> getStatuses() {
        return statuses;
    }
}
