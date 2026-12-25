package si.satellix.notification.api;

import io.quarkus.security.Authenticated;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ForbiddenException;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import org.eclipse.microprofile.jwt.JsonWebToken;
import si.satellix.notification.api.generated.RemindersApi;
import si.satellix.notification.api.generated.model.CreateReminderRequest;
import si.satellix.notification.api.generated.model.Reminder;
import si.satellix.notification.api.generated.model.RemindersPage;
import si.satellix.notification.services.ReminderEntry;
import si.satellix.notification.services.ReminderService;
import si.satellix.notification.services.error.ReminderNotFoundException;

import java.net.URI;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

@ApplicationScoped
@Authenticated
public class RemindersResource implements RemindersApi {
    private final ReminderService reminderService;
    private final JsonWebToken jwt;
    private final UriInfo uriInfo;

    @Inject
    public RemindersResource(ReminderService reminderService, JsonWebToken jwt, UriInfo uriInfo) {
        this.reminderService = reminderService;
        this.jwt = jwt;
        this.uriInfo = uriInfo;
    }

    private ReminderService.Owner currentOwner() {
        return new ReminderService.Owner(
                jwt.getIssuer(), // iss
                jwt.getSubject() // sub
        );
    }

    private String verifiedEmail() {
        String email = jwt.getClaim("email");
        Boolean verified = jwt.getClaim("email_verified");

        if (email == null || verified == null || email.isBlank() || !verified) {
            throw new ForbiddenException("Creating a reminder requires a verified email address");
        }

        return email;
    }

    @Override
    public Response cancelReminder(UUID reminderId) {
        reminderService.cancelReminder(reminderId, currentOwner());

        return Response
                .status(Response.Status.NO_CONTENT)
                .build();
    }

    @Override
    public Response createReminder(CreateReminderRequest createReminderRequest) {
        ReminderEntry reminder = reminderService.createReminder(currentOwner(), verifiedEmail(), toCreateReminder(createReminderRequest));

        URI location = uriInfo.getAbsolutePathBuilder() // http://localhost:8081/v1/reminders
                .path(reminder.id().toString())
                .build();

        return Response
                .status(Response.Status.CREATED)
                .location(location)
                .entity(toReminder(reminder))
                .build();
    }

    // helper mapper
    private static ReminderService.CreateReminder toCreateReminder(CreateReminderRequest req) {
        return new ReminderService.CreateReminder(
                req.getNoradId(),
                req.getSatelliteName(),
                req.getLatitude(),
                req.getLongitude(),
                req.getAltitudeMeters(),
                req.getPassStartTime().toInstant(),
                req.getPassEndTime().toInstant(),
                req.getMaxElevationDegrees(),
                req.getMinutesBefore()
        );
    }

    @Override
    public Response getReminder(UUID reminderId) {
        ReminderEntry reminderEntry = reminderService.findById(reminderId, currentOwner())
                .orElseThrow(ReminderNotFoundException::new);

        return Response
                .status(Response.Status.OK)
                .entity(toReminder(reminderEntry))
                .build();
    }

    @Override
    public Response listReminders(String scope, Integer offset, Integer limit) {
        boolean history = switch (scope) {
            case "active" -> false;
            case "history" -> true;
            default -> throw new BadRequestException("scope must be one of: active, history");
        };

        ReminderService.Page result = reminderService.listReminders(currentOwner(), history, offset, limit);

        RemindersPage page = new RemindersPage();
        page.setItems(result.items().stream().map(RemindersResource::toReminder).toList());
        page.setOffset(offset);
        page.setLimit(limit);
        page.setTotalItems(result.totalItems());
        page.setHasNext(result.nextOffset() != null);
        page.setNextOffset(result.nextOffset());

        return Response
                .status(Response.Status.OK)
                .entity(page)
                .build();
    }

    private static Reminder toReminder(ReminderEntry entry) {
        Reminder.StatusEnum status = Reminder.StatusEnum.valueOf(
                entry.status().name()
        );

        Reminder.CancellationReasonEnum cancellationReason = null;

        if (entry.cancellationReason() != null) {
            cancellationReason = Reminder.CancellationReasonEnum.valueOf(
                    entry.cancellationReason().name()
            );
        }

        OffsetDateTime completedAt = null;

        if (entry.completedAt() != null) {
            completedAt = OffsetDateTime.ofInstant(entry.completedAt(), ZoneOffset.UTC);
        }

        return new Reminder(
                entry.id(),
                entry.noradId(),
                entry.satelliteName(),
                entry.latitude(),
                entry.longitude(),
                entry.altitudeMeters(),
                OffsetDateTime.ofInstant(entry.passStartTime(), ZoneOffset.UTC),
                OffsetDateTime.ofInstant(entry.passEndTime(), ZoneOffset.UTC),
                entry.maxElevationDegrees(),
                entry.minutesBefore(),
                OffsetDateTime.ofInstant(entry.scheduledAt(), ZoneOffset.UTC),
                status,
                OffsetDateTime.ofInstant(entry.createdAt(), ZoneOffset.UTC),
                completedAt,
                cancellationReason
        );
    }
}
