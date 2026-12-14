package si.satellix.satellite.services.error;

public class N2YOException extends RuntimeException {
    public enum Kind {
        UNAVAILABLE,
        BAD_RESPONSE
    }

    private final Kind kind;

    public N2YOException(Kind kind, String message) {
        super(message);
        this.kind = kind;
    }

    public static N2YOException badResponse() {
        return new N2YOException(
                Kind.BAD_RESPONSE,
                "The satellite prediction provider returned an unusable response."
        );
    }

    public static N2YOException unavailable() {
        return new N2YOException(
                Kind.UNAVAILABLE,
                "The satellite prediction provider is unavailable."
        );
    }

    public Kind kind() {
        return kind;
    }
}
