package si.satellix.notification.api.error;

import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import si.satellix.notification.api.generated.model.Problem;
import si.satellix.notification.services.error.ReminderConflictException;

@Provider
public class ReminderConflictExceptionMapper implements ExceptionMapper<ReminderConflictException> {
    @Override
    public Response toResponse(ReminderConflictException exception) {
        Response.Status status = Response.Status.CONFLICT;

        Problem problem = new Problem();
        problem.setTitle(status.getReasonPhrase());
        problem.setDetail(exception.getMessage());
        problem.setStatus(status.getStatusCode());

        return Response
                .status(status)
                .type("application/problem+json")
                .entity(problem)
                .build();
    }
}