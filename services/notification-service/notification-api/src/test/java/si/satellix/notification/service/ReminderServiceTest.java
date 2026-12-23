package si.satellix.notification.service;

import io.quarkus.test.TestTransaction;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import si.satellix.notification.persistence.ReminderDao;
import si.satellix.notification.services.ReminderEntry;
import si.satellix.notification.services.ReminderService;
import si.satellix.notification.services.error.InvalidReminderException;
import si.satellix.notification.services.error.ReminderConflictException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
public class ReminderServiceTest {
    private static final String EMAIL = "matevz@kovacic.si";

    @Inject
    ReminderService reminderService;

    @Inject
    EntityManager em;

    private final ReminderService.Owner owner = new ReminderService.Owner(
            "prpo-issuer", UUID.randomUUID().toString()
    );

    private static ReminderService.CreateReminder request(Instant start, int minutesBefore) {
        return new ReminderService.CreateReminder(
                25544,
                "ISS (ZARYA)",
                46.0569,
                14.5058,
                BigDecimal.ZERO,
                start,
                start.plus(6, ChronoUnit.MINUTES),
                new BigDecimal("58.4"),
                minutesBefore
        );
    }

    @Test
    @TestTransaction
    void createsScheduledReminder() {
        Instant start = Instant.now()
                .truncatedTo(ChronoUnit.SECONDS)
                .plus(1, ChronoUnit.DAYS);

        ReminderEntry created = reminderService.createReminder(
                owner, EMAIL, request(start, 15)
        );

        assertNotNull(created.id());
        assertEquals(25544, created.noradId());
        assertEquals("ISS (ZARYA)", created.satelliteName());
        assertEquals(ReminderEntry.Status.SCHEDULED, created.status());
        assertEquals(start.minus(15, ChronoUnit.MINUTES), created.scheduledAt());
        assertNull(created.completedAt());
        assertNull(created.cancellationReason());

        // ponovno preberemo zapis iz baze
        em.clear();

        ReminderEntry found = reminderService
                .findById(created.id(), owner)
                .orElseThrow();

        assertEquals(created.id(), found.id());
        assertEquals(created.scheduledAt(), found.scheduledAt());
        assertEquals(ReminderEntry.Status.SCHEDULED, found.status());
    }

    @Test
    @TestTransaction
    void rejectsInvalidMinutesBefore() {
        Instant start = Instant.now().plus(1, ChronoUnit.DAYS);

        assertThrows(InvalidReminderException.class, () ->
                reminderService.createReminder(owner, EMAIL, request(start, 0))
        );
    }

    @Test
    @TestTransaction
    void rejectsPassMoreThanTenDaysAway() {
        Instant start = Instant.now().plus(11, ChronoUnit.DAYS);

        assertThrows(InvalidReminderException.class, () ->
                reminderService.createReminder(owner, EMAIL, request(start, 15))
        );
    }

    @Test
    @TestTransaction
    void rejectsDuplicateActiveReminder() {
        Instant start = Instant.now()
                .truncatedTo(ChronoUnit.SECONDS)
                .plus(1, ChronoUnit.DAYS);

        reminderService.createReminder(owner, EMAIL, request(start, 15));

        // isti prelet in lokacija, drugacen zamik
        ReminderConflictException exception = assertThrows(
                ReminderConflictException.class,
                () -> reminderService.createReminder(owner, EMAIL, request(start, 30))
        );

        assertInstanceOf(
                ReminderDao.DuplicateActivePassException.class,
                exception.getCause()
        );
    }

    @Test
    @TestTransaction
    void rejectsSixthActiveReminder() {
        Instant start = Instant.now()
                .truncatedTo(ChronoUnit.SECONDS)
                .plus(1, ChronoUnit.DAYS);

        for (int i = 0; i < 5; i++) {
            reminderService.createReminder(
                    owner, EMAIL, request(start.plus(i, ChronoUnit.HOURS), 15)
            );
        }

        assertThrows(ReminderConflictException.class, () ->
                reminderService.createReminder(
                        owner, EMAIL, request(start.plus(5, ChronoUnit.HOURS), 15)
                )
        );
    }
}
