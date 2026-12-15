package si.satellix.satellite.api;

import io.vertx.core.http.HttpServerRequest;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerRequestFilter;
import jakarta.ws.rs.container.ResourceInfo;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.Provider;
import si.satellix.satellite.api.generated.model.Problem;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;

// #DISCLOSURE:AI
// pomagal z implementacijo - pokazal kaj je ContainerRequestFilter in da to sploh obstaja
// moja prejsnja verzija je imela @RateLimit iz SMALLRYE ampak to je samo za rate limit klica posamezne metode ne pa vezano na ip
@Provider
@ApplicationScoped
public class IPRateLimitFilter implements ContainerRequestFilter {
    private static final int REQUESTS_PER_WINDOW = 20;
    private static final long WINDOW_NANOSECONDS = TimeUnit.MINUTES.toNanos(1);

    private final Map<String, Integer> requestsByIP = new HashMap<>();
    private static long windowStartedAt = System.nanoTime();

    // ena instanca je narejena za vsak request
    @Context
    HttpServerRequest request;

    @Context
    ResourceInfo resourceInfo;

    @Override
    public void filter(ContainerRequestContext requestContext) throws IOException {
        Class<?> resource = resourceInfo.getResourceClass();
        if (resource != SatelliteResource.class
                && resource != TrackingResource.class
                && resource != VisualPassResource.class) {
            return;
        }

        long retryAfterSeconds = checkLimit(request.remoteAddress().hostAddress());
        if (retryAfterSeconds == 0) {
            // vse okej, smo znotraj okna
            return;
        }

        Response.Status status = Response.Status.TOO_MANY_REQUESTS;

        Problem problem = new Problem();
        problem.setStatus(status.getStatusCode());
        problem.setTitle("Too Many Requests");
        problem.setDetail("Request budget exceeded. Retry later.");

        requestContext.abortWith(Response
                .status(status)
                .type("application/problem+json")
                .header("Retry-After", retryAfterSeconds)
                .entity(problem)
                .build()
        );
    }

    private synchronized long checkLimit(String ip) {
        long now = System.nanoTime();
        long elapsed = now - windowStartedAt;
        if (elapsed >= WINDOW_NANOSECONDS) {
            requestsByIP.clear();
            windowStartedAt = now;
            elapsed = 0;
        }

        int count = requestsByIP.getOrDefault(ip, 0);
        if (count < REQUESTS_PER_WINDOW) {
            requestsByIP.put(ip, count + 1);
            return 0;
        }

        return Math.ceilDiv(WINDOW_NANOSECONDS - elapsed, TimeUnit.SECONDS.toNanos(1));
    }
}

