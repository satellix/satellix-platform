package si.satellix.satellite.api.error;

import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import si.satellix.satellite.api.generated.model.Problem;
import si.satellix.satellite.services.error.SatelliteCatalogUnavailableException;

@Provider
public class SatelliteCatalogUnavailableExceptionMapper implements ExceptionMapper<SatelliteCatalogUnavailableException> {
    @Override
    public Response toResponse(SatelliteCatalogUnavailableException exception) {
        Response.Status status = Response.Status.SERVICE_UNAVAILABLE;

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
