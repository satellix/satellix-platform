package si.satellix.notification.api.error;

import jakarta.ws.rs.ForbiddenException;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import si.satellix.notification.api.generated.model.Problem;

// ce v String verifiedEmail ni emaila
@Provider
public class ForbiddenExceptionMapper implements ExceptionMapper<ForbiddenException> {
    @Override
    public Response toResponse(ForbiddenException exception) {
        Response.Status status = Response.Status.FORBIDDEN;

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