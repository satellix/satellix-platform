--liquibase formatted sql
--changeset satellix:001-create-satellite

CREATE TABLE satellite (
    id UUID PRIMARY KEY,
    norad_id INTEGER NOT NULL UNIQUE CHECK (norad_id > 0),
    name TEXT NOT NULL CHECK (char_length(name) > 0),
    international_designator TEXT,
    owner TEXT,
    launch_date DATE,
    orbital_period_minutes NUMERIC CHECK (orbital_period_minutes >= 0)
);

--rollback DROP TABLE satellite