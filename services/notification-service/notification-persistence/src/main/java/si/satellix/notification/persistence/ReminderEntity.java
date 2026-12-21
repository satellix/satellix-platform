package si.satellix.notification.persistence;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

//UUID  UUID
//INTEGER NOT NULL  int
//DOUBLE PRECISION NOT NULL  double
//TEXT  String
//NUMERIC  BigDecimal
//TIMESTAMPTZ  Instant
//VARCHAR s stanji  enum

@Entity
@Table(name = "reminder")
public class ReminderEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private String issuer;

    @Column(name = "user_id", nullable = false)
    private String userId;

    @Column(nullable = false)
    private String email;

    @Column(name = "norad_id", nullable = false)
    private int noradId;

    @Column(name = "satellite_name", nullable = false, length = 100)
    private String satelliteName;

    @Column(nullable = false)
    private double latitude;

    @Column(nullable = false)
    private double longitude;

    @Column(name = "altitude_meters", nullable = false)
    private BigDecimal altitudeMeters;

    @Column(name = "pass_start_time", nullable = false)
    private Instant passStartTime;

    @Column(name = "pass_end_time", nullable = false)
    private Instant passEndTime;

    @Column(name = "max_elevation_degrees", nullable = false)
    private BigDecimal maxElevationDegrees;

    @Column(name = "minutes_before", nullable = false)
    private int minutesBefore;

    public enum Status {
        SCHEDULED,
        PROCESSING,
        SENT,
        CANCELLED,
        EXPIRED,
        FAILED
    }

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.SCHEDULED;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "scheduled_at", nullable = false)
    private Instant scheduledAt;

    @Column(name = "completed_at", nullable = true)
    private Instant completedAt;

    public enum CancellationReason {
        USER_REQUESTED,
        SATELLITE_REMOVED
    }

    @Enumerated(EnumType.STRING)
    @Column(name = "cancellation_reason", nullable = true, length = 32)
    private CancellationReason cancellationReason;

    @Column(name = "attempt_count", nullable = false)
    private int attemptCount = 0;

    @Column(name = "next_attempt_at", nullable = false)
    private Instant nextAttemptAt;

    @Column(name = "processing_started_at", nullable = true)
    private Instant processingStartedAt;

    // ta konstruktor uporablja HibernateORM
    protected ReminderEntity() {
    }

    public ReminderEntity(
            String issuer, String userId, String email,
            int noradId, String satelliteName,
            double latitude, double longitude, BigDecimal altitudeMeters,
            Instant passStartTime, Instant passEndTime,
            BigDecimal maxElevationDegrees, int minutesBefore,
            Instant createdAt, Instant scheduledAt
    ) {
        this.issuer = issuer;
        this.userId = userId;
        this.email = email;

        this.noradId = noradId;
        this.satelliteName = satelliteName;
        this.latitude = latitude;
        this.longitude = longitude;
        this.altitudeMeters = altitudeMeters;

        this.passStartTime = passStartTime;
        this.passEndTime = passEndTime;
        this.maxElevationDegrees = maxElevationDegrees;
        this.minutesBefore = minutesBefore;

        this.createdAt = createdAt;
        this.scheduledAt = scheduledAt;

        // prvi poskus je ob nacrtovanem casu
        this.nextAttemptAt = scheduledAt;
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public String getIssuer() {
        return issuer;
    }

    public void setIssuer(String issuer) {
        this.issuer = issuer;
    }

    public String getUserId() {
        return userId;
    }

    public void setUserId(String userId) {
        this.userId = userId;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public int getNoradId() {
        return noradId;
    }

    public void setNoradId(int noradId) {
        this.noradId = noradId;
    }

    public String getSatelliteName() {
        return satelliteName;
    }

    public void setSatelliteName(String satelliteName) {
        this.satelliteName = satelliteName;
    }

    public double getLatitude() {
        return latitude;
    }

    public void setLatitude(double latitude) {
        this.latitude = latitude;
    }

    public double getLongitude() {
        return longitude;
    }

    public void setLongitude(double longitude) {
        this.longitude = longitude;
    }

    public BigDecimal getAltitudeMeters() {
        return altitudeMeters;
    }

    public void setAltitudeMeters(BigDecimal altitudeMeters) {
        this.altitudeMeters = altitudeMeters;
    }

    public Instant getPassStartTime() {
        return passStartTime;
    }

    public void setPassStartTime(Instant passStartTime) {
        this.passStartTime = passStartTime;
    }

    public Instant getPassEndTime() {
        return passEndTime;
    }

    public void setPassEndTime(Instant passEndTime) {
        this.passEndTime = passEndTime;
    }

    public BigDecimal getMaxElevationDegrees() {
        return maxElevationDegrees;
    }

    public void setMaxElevationDegrees(BigDecimal maxElevationDegrees) {
        this.maxElevationDegrees = maxElevationDegrees;
    }

    public int getMinutesBefore() {
        return minutesBefore;
    }

    public void setMinutesBefore(int minutesBefore) {
        this.minutesBefore = minutesBefore;
    }

    public Status getStatus() {
        return status;
    }

    public void setStatus(Status status) {
        this.status = status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getScheduledAt() {
        return scheduledAt;
    }

    public void setScheduledAt(Instant scheduledAt) {
        this.scheduledAt = scheduledAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }

    public void setCompletedAt(Instant completedAt) {
        this.completedAt = completedAt;
    }

    public CancellationReason getCancellationReason() {
        return cancellationReason;
    }

    public void setCancellationReason(CancellationReason cancellationReason) {
        this.cancellationReason = cancellationReason;
    }

    public int getAttemptCount() {
        return attemptCount;
    }

    public void setAttemptCount(int attemptCount) {
        this.attemptCount = attemptCount;
    }

    public Instant getNextAttemptAt() {
        return nextAttemptAt;
    }

    public void setNextAttemptAt(Instant nextAttemptAt) {
        this.nextAttemptAt = nextAttemptAt;
    }

    public Instant getProcessingStartedAt() {
        return processingStartedAt;
    }

    public void setProcessingStartedAt(Instant processingStartedAt) {
        this.processingStartedAt = processingStartedAt;
    }
}