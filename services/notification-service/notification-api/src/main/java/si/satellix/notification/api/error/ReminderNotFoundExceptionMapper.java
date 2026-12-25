package si.satellix.notification.api.error;

import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import si.satellix.notification.api.generated.model.Problem;
import si.satellix.notification.services.error.ReminderNotFoundException;

@Provider
public class ReminderNotFoundExceptionMapper implements ExceptionMapper<ReminderNotFoundException> {
    @Override
    public Response toResponse(ReminderNotFoundException exception) {
        Response.Status status = Response.Status.NOT_FOUND;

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
