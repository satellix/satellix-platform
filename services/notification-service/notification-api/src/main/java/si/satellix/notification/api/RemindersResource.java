package si.satellix.notification.api;

import io.quarkus.security.Authenticated;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.ws.rs.core.Response;
import si.satellix.notification.api.generated.RemindersApi;
import si.satellix.notification.api.generated.model.CreateReminderRequest;

import java.util.UUID;

@ApplicationScoped
@Authenticated
public class RemindersResource implements RemindersApi {
    @Override
    public Response cancelReminder(UUID reminderId) {
        return Response.status(Response.Status.NOT_IMPLEMENTED).build();
    }

    @Override
    public Response createReminder(CreateReminderRequest createReminderRequest) {
        return Response.status(Response.Status.NOT_IMPLEMENTED).build();
    }

    @Override
    public Response getReminder(UUID reminderId) {
        return Response.status(Response.Status.NOT_IMPLEMENTED).build();
    }

    @Override
    public Response listReminders(String scope, Integer offset, Integer limit) {
        return Response.status(Response.Status.NOT_IMPLEMENTED).build();
    }
}
