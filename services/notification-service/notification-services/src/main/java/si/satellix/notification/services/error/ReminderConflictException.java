package si.satellix.notification.services.error;

public class ReminderConflictException extends RuntimeException {
    // ko napako ugotovimo na services nivoju
    public ReminderConflictException(String message) {
        super(message);
    }

    // ko napako odkrije db
    public ReminderConflictException(String message, Throwable cause) {
        super(message, cause);
    }
}
