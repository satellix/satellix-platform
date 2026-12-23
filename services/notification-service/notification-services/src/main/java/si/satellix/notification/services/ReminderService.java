package si.satellix.notification.services;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import si.satellix.notification.persistence.ReminderDao;
import si.satellix.notification.persistence.ReminderEntity;
import si.satellix.notification.persistence.Scope;
import si.satellix.notification.services.error.InvalidReminderException;
import si.satellix.notification.services.error.ReminderConflictException;
import si.satellix.notification.services.error.ReminderNotFoundException;
import si.satellix.notification.services.error.ReminderNotScheduledException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class ReminderService {
    private static final int MAX_ACTIVE_REMINDERS = 5;
    private static final int MAX_PASS_DAYS = 10;

    private final ReminderDao reminderDao;

    @Inject
    public ReminderService(ReminderDao reminderDao) {
        this.reminderDao = reminderDao;
    }

    public record Owner(String issuer, String userId) {
    }

    @Transactional
    public Optional<ReminderEntry> findById(UUID reminderId, Owner owner) {
        return reminderDao
                .findByIdAndOwner(reminderId, owner.issuer, owner.userId)
                .map(ReminderService::toReminderEntry);
    }

    public record Page(
            List<ReminderEntry> items,
            int totalItems,
            Integer nextOffset
    ) {
    }

    @Transactional
    public Page listReminders(Owner owner, boolean history, int offset, int limit) {
        Scope scope = history ? Scope.HISTORY : Scope.ACTIVE;

        ReminderDao.Page result = reminderDao.findPage(owner.issuer(), owner.userId(), scope, offset, limit);

        List<ReminderEntry> items = result.items().stream().map(ReminderService::toReminderEntry).toList();

        long end = (long) offset + (long) items.size();
        Integer nextOffset = end < result.totalItems() ? Math.toIntExact(end) : null;

        return new Page(items, Math.toIntExact(result.totalItems()), nextOffset);
    }

    @Transactional
    public void cancelReminder(UUID reminderId, Owner owner) {
        boolean canceled = reminderDao.cancelScheduled(reminderId, owner.issuer(), owner.userId(), Instant.now());
        /*
            "204":description: Reminder cancelled.
            "400":$ref: "#/components/responses/BadRequest"
            "401":$ref: "#/components/responses/Unauthorized"
            "404":$ref: "#/components/responses/ReminderNotFound"
            "409":$ref: "#/components/responses/Conflict"
            "500":$ref: "#/components/responses/InternalError"
            "503":$ref: "#/components/responses/ServiceUnavailable"
         */
        if (!canceled) {
            Optional<ReminderEntry> reminder = reminderDao
                    .findByIdAndOwner(reminderId, owner.issuer(), owner.userId())
                    .map(ReminderService::toReminderEntry);

            if (reminder.isEmpty()) {
                // 404
                throw new ReminderNotFoundException();
            }

            // 409
            throw new ReminderNotScheduledException();
        }
    }

    // vsi podatki pridobljeni od uporabnika (iz api plasti)
    public record CreateReminder(
            int noradId,
            String satelliteName,
            double latitude,
            double longitude,
            BigDecimal altitudeMeters,
            Instant passStartTime,
            Instant passEndTime,
            BigDecimal maxElevationDegrees,
            int minutesBefore
    ) {
    }

    @Transactional
    public ReminderEntry createReminder(Owner owner, String email, CreateReminder request) {
        if (request == null) {
            throw new InvalidReminderException("Reminder request is required");
        }

        if (request.altitudeMeters() == null) {
            throw new InvalidReminderException("altitudeMeters must be a number");
        }

        // socasni zahtevki istega uporabnika ne morajo biti obravnavani socasno ker bi lahko prislo do
        // presega max 5 reminderjev
        reminderDao.lockOwner(owner.issuer(), owner.userId());

        Instant now = Instant.now();
        Instant scheduledAt = calculateScheduledAt(request, now); // throws

        long activeReminders = reminderDao.countByScope(owner.issuer(), owner.userId(), Scope.ACTIVE);

        if (activeReminders >= MAX_ACTIVE_REMINDERS) {
            throw new ReminderConflictException(
                    "You can have at most " + MAX_ACTIVE_REMINDERS + " active reminders"
            );
        }

        ReminderEntity reminder = new ReminderEntity(
                owner.issuer(),
                owner.userId(),
                email,
                request.noradId(),
                request.satelliteName(),
                request.latitude(),
                request.longitude(),
                request.altitudeMeters(),
                request.passStartTime(),
                request.passEndTime(),
                request.maxElevationDegrees(),
                request.minutesBefore(),
                now,
                scheduledAt
        );

        try {
            reminderDao.persist(reminder);
        } catch (ReminderDao.DuplicateActivePassException e) {
            throw new ReminderConflictException("An active reminder already exists for this pass and location", e);
        }

        return toReminderEntry(reminder);
    }

    private static Instant calculateScheduledAt(CreateReminder request, Instant now) {
        if (request.minutesBefore() < 1) {
            throw new InvalidReminderException(
                    "minutesBefore must be at least 1"
            );
        }

        if (!request.passEndTime().isAfter(request.passStartTime())) {
            throw new InvalidReminderException(
                    "The pass must end after it starts"
            );
        }

        Instant latestPassStart = now.plus(MAX_PASS_DAYS, ChronoUnit.DAYS);

        if (request.passStartTime().isAfter(latestPassStart)) {
            throw new InvalidReminderException(
                    "The pass must start within the next " + MAX_PASS_DAYS + " days"
            );
        }

        Instant scheduledAt = request.passStartTime()
                .minus(request.minutesBefore(), ChronoUnit.MINUTES);

        if (!scheduledAt.isAfter(now)) {
            throw new InvalidReminderException(
                    "The scheduled time must be in the future"
            );
        }

        return scheduledAt;
    }


    private static ReminderEntry toReminderEntry(ReminderEntity entity) {
        ReminderEntry.Status status = ReminderEntry.Status.valueOf(
                entity.getStatus().name()
        );

        ReminderEntry.CancellationReason cancellationReason = null;

        if (entity.getCancellationReason() != null) {
            cancellationReason = ReminderEntry.CancellationReason.valueOf(
                    entity.getCancellationReason().name()
            );
        }

        return new ReminderEntry(
                entity.getId(),
                entity.getNoradId(),
                entity.getSatelliteName(),
                entity.getLatitude(),
                entity.getLongitude(),
                entity.getAltitudeMeters(),
                entity.getPassStartTime(),
                entity.getPassEndTime(),
                entity.getMaxElevationDegrees(),
                entity.getMinutesBefore(),
                entity.getScheduledAt(),
                status,
                entity.getCreatedAt(),
                entity.getCompletedAt(),
                cancellationReason
        );
    }
}
