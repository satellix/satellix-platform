package si.satellix.notification.services.error;

public class ReminderNotScheduledException extends RuntimeException {
    public ReminderNotScheduledException() {
        super("Reminder not scheduled");
    }
}
