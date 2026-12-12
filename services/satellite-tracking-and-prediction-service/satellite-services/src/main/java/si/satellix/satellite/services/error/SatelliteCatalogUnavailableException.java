package si.satellix.satellite.services.error;

// po openapi pogodbi (12.12.2026) ne nalozen katalog satelitov vraca 503 - Service Unavailable ne
// pa 404 - Not Found
public class SatelliteCatalogUnavailableException extends RuntimeException {
    public SatelliteCatalogUnavailableException() {
        super("The satellite catalog has not been imported yet");
    }
}
