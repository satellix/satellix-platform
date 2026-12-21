-- liquibase formatted sql
-- changeset satellix:001-create-reminder

CREATE TABLE reminder
(
    -- za koga je reminder
    id                    UUID PRIMARY KEY,
    issuer                TEXT             NOT NULL, -- keycloak iss (kdo je izdal jwt zeton)
    user_id               TEXT             NOT NULL, -- keycloak sub (subject)
    email                 TEXT             NOT NULL,

    -- podatki satelita
    norad_id              INTEGER          NOT NULL CHECK (norad_id > 0),
    satellite_name        VARCHAR(100)     NOT NULL CHECK (char_length(satellite_name) > 0),
    latitude              DOUBLE PRECISION NOT NULL CHECK (-90 <= latitude AND latitude <= 90),
    longitude             DOUBLE PRECISION NOT NULL CHECK (-180 <= longitude AND longitude <= 180),
    altitude_meters       NUMERIC          NOT NULL CHECK (-500 <= altitude_meters AND altitude_meters <= 10000),

    -- podatki preleta
    pass_start_time       TIMESTAMPTZ      NOT NULL,
    pass_end_time         TIMESTAMPTZ      NOT NULL CHECK (pass_end_time > pass_start_time),
    max_elevation_degrees NUMERIC          NOT NULL CHECK (0 <= max_elevation_degrees AND max_elevation_degrees <= 90),
    minutes_before        INTEGER          NOT NULL CHECK (minutes_before >= 1),

    -- zivljenski cikel
    status                VARCHAR(20)      NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN
                                                                               ('SCHEDULED', 'PROCESSING', 'SENT',
                                                                                'CANCELLED', 'EXPIRED', 'FAILED')),
    created_at            TIMESTAMPTZ      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    scheduled_at          TIMESTAMPTZ      NOT NULL,
    completed_at          TIMESTAMPTZ,
    cancellation_reason   VARCHAR(32) CHECK (cancellation_reason IN ('USER_REQUESTED', 'SATELLITE_REMOVED')),

    -- interno stanje
    attempt_count         INTEGER          NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    next_attempt_at       TIMESTAMPTZ      NOT NULL,
    processing_started_at TIMESTAMPTZ
);

-- #DISCLOSURE:AI
-- uporabljen za UNIQUE INDEX da uporabnik ne more imeti za isti prelet vec opomnikov
-- uporabnik ima lahko samo en aktiven reminder za isti prelet in lokacijo
CREATE UNIQUE INDEX uq_reminder_active_pass
    ON reminder (
                 issuer,
                 user_id,
                 norad_id,
                 latitude,
                 longitude,
                 altitude_meters,
                 pass_start_time
        ) WHERE status IN ('SCHEDULED', 'PROCESSING');

CREATE INDEX idx_reminder_user ON reminder (issuer, user_id);

-- scheduler bo iskal reminderje tako da je next_attempt_at <= NOW && status == 'SCHEDULED'
CREATE INDEX idx_reminder_pending ON reminder (next_attempt_at) WHERE status = 'SCHEDULED';

-- rollback DROP INDEX idx_reminder_pending;
-- rollback DROP INDEX idx_reminder_user;
-- rollback DROP INDEX uq_reminder_active_pass;
-- rollback DROP TABLE reminder;