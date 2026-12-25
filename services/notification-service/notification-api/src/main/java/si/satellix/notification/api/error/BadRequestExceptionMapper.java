package si.satellix.notification.api.error;

import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import si.satellix.notification.api.generated.model.Problem;

// za npr active/history v RemindersResource.java
@Provider
public class BadRequestExceptionMapper implements ExceptionMapper<BadRequestException> {
    @Override
    public Response toResponse(BadRequestException exception) {
        Response.Status status = Response.Status.BAD_REQUEST;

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