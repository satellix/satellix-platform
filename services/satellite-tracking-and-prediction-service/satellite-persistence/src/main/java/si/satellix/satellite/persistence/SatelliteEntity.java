package si.satellix.satellite.persistence;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "satellite")
public class SatelliteEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "norad_id", nullable = false, unique = true)
    private int noradId;

    @Column(name = "name", nullable = false, columnDefinition = "TEXT")
    private String name;

    @Column(name = "international_designator", columnDefinition = "TEXT")
    private String internationalDesignator;

    @Column(name = "owner", columnDefinition = "TEXT")
    private String owner;

    @Column(name = "launch_date", columnDefinition = "DATE")
    private LocalDate launchDate;

    @Column(name = "orbital_period_minutes", columnDefinition = "NUMERIC")
    private BigDecimal orbitalPeriodMinutes;

    // ta konstruktor uporabi Hibernate ORM
    protected SatelliteEntity() {
    }

    public SatelliteEntity(
            int noradId, String name, String internationalDesignator,
            String owner, LocalDate launchDate, BigDecimal orbitalPeriodMinutes
    ) {
        this.noradId = noradId;
        this.name = name;
        this.internationalDesignator = internationalDesignator;
        this.owner = owner;
        this.launchDate = launchDate;
        this.orbitalPeriodMinutes = orbitalPeriodMinutes;
    }

    public int getNoradId() {
        return noradId;
    }

    public String getName() {
        return name;
    }

    public String getInternationalDesignator() {
        return internationalDesignator;
    }

    public String getOwner() {
        return owner;
    }

    public LocalDate getLaunchDate() {
        return launchDate;
    }

    public BigDecimal getOrbitalPeriodMinutes() {
        return orbitalPeriodMinutes;
    }

    void updateDetailsFrom(SatelliteEntity incoming){
        // norad id identificira isti satelit zato se ohrani norad id in UUID
        this.name = incoming.name;
        this.internationalDesignator = incoming.internationalDesignator;
        this.owner = incoming.owner;
        this.launchDate = incoming.launchDate;
        this.orbitalPeriodMinutes = incoming.orbitalPeriodMinutes;
    }
}