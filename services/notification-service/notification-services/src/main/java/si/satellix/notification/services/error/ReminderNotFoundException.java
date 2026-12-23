package si.satellix.notification.services.error;

public class ReminderNotFoundException extends RuntimeException {
    public ReminderNotFoundException() {
        super("Reminder not found");
    }
}
