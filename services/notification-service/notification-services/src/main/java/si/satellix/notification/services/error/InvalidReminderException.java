package si.satellix.notification.services.error;

public class InvalidReminderException extends RuntimeException {
    public InvalidReminderException(String message) {
        super(message);
    }
}
