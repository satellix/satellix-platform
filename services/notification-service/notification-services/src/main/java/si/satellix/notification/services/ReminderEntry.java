package si.satellix.notification.services;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record ReminderEntry(
        UUID id,
        int noradId,
        String satelliteName,
        double latitude,
        double longitude,
        BigDecimal altitudeMeters,
        Instant passStartTime,
        Instant passEndTime,
        BigDecimal maxElevationDegrees,
        int minutesBefore,
        Instant scheduledAt,
        Status status,
        Instant createdAt,
        Instant completedAt,
        CancellationReason cancellationReason
) {
    public enum Status {
        SCHEDULED,
        PROCESSING,
        SENT,
        CANCELLED,
        EXPIRED,
        FAILED
    }

    public enum CancellationReason {
        USER_REQUESTED,
        SATELLITE_REMOVED
    }
}