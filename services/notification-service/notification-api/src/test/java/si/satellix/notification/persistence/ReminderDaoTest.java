package si.satellix.notification.persistence;

import io.quarkus.test.TestTransaction;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
public class ReminderDaoTest {
    @Inject
    EntityManager em;

    @Inject
    ReminderDao reminderDao;

    @Test
    @TestTransaction
    void persistsReminderAndFindsItOnlyForItsOwner() {
        Instant createdAt = Instant.parse("2026-12-19T17:00:00Z");
        Instant start = Instant.parse("2026-12-19T17:30:00Z");
        Instant scheduledAt = Instant.parse("2026-12-19T17:15:00Z");

        ReminderEntity reminder = new ReminderEntity(
                "prpo-issuer", "matevz-kovacic", "matevz@kovacic.si",
                25544, "ISS (ZARYA)",
                46.0569, 14.5058, BigDecimal.ZERO,
                start, Instant.parse("2026-12-19T17:36:00Z"),
                new BigDecimal("58.4"), 15,
                createdAt, scheduledAt
        );

        reminderDao.persist(reminder);
        em.flush();

        UUID reminderId = reminder.getId();
        assertNotNull(reminderId);

        // pobrisi iz em konteksta
        em.clear();

        ReminderEntity found = reminderDao.findByIdAndOwner(
                reminderId,
                "prpo-issuer",
                "matevz-kovacic"
        ).orElseThrow();

        assertEquals(reminderId, found.getId());
        assertEquals(ReminderEntity.Status.SCHEDULED, found.getStatus());
        assertEquals(scheduledAt, found.getScheduledAt());
        assertEquals(scheduledAt, found.getNextAttemptAt());

        assertTrue(reminderDao
                .findByIdAndOwner(reminderId, "prpo-issuer", "user-2")
                .isEmpty());

        assertTrue(reminderDao
                .findByIdAndOwner(reminderId, "prpo-fake-issuer", "matevz-kovacic")
                .isEmpty());
    }

    @Test
    @TestTransaction
    void returnsEmptyForUnknownReminder() {
        UUID unknownReminderId = UUID.randomUUID();

        Optional<ReminderEntity> reminder = reminderDao
                .findByIdAndOwner(unknownReminderId, "prpo-issuer", "matevz-kovacic");

        assertFalse(reminder.isPresent());
    }


}
