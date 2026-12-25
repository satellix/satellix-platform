package si.satellix.notification.api.error;

import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import si.satellix.notification.api.generated.model.Problem;
import si.satellix.notification.services.error.InvalidReminderException;

@Provider
public class InvalidReminderExceptionMapper implements ExceptionMapper<InvalidReminderException> {
    @Override
    public Response toResponse(InvalidReminderException exception) {
        int status = 422; // tega ni nvm zakaj

        Problem problem = new Problem();
        problem.setTitle("Unprocessable Content");
        problem.setDetail(exception.getMessage());
        problem.setStatus(status);

        return Response
                .status(status)
                .type("application/problem+json")
                .entity(problem)
                .build();
    }
}