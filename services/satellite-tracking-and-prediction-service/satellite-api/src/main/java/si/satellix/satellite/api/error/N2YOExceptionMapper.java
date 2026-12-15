package si.satellix.satellite.api.error;

import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import si.satellix.satellite.api.generated.model.Problem;
import si.satellix.satellite.services.error.N2YOException;

@Provider
public class N2YOExceptionMapper implements ExceptionMapper<N2YOException> {
    @Override
    public Response toResponse(N2YOException exception) {
        Response.Status status = exception.kind() == N2YOException.Kind.BAD_RESPONSE
                ? Response.Status.BAD_GATEWAY
                : Response.Status.SERVICE_UNAVAILABLE;

        Problem problem = new Problem();
        problem.setTitle(status.getReasonPhrase());
        problem.setStatus(status.getStatusCode());
        problem.setDetail(exception.getMessage());

        return Response.status(status)
                .type("application/problem+json")
                .entity(problem)
                .build();
    }
}
