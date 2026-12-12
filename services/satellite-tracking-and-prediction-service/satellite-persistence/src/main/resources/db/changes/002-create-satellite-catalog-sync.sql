--liquibase formatted sql
--changeset satellix:002-create-satellite-catalog-sync

CREATE TABLE satellite_catalog_sync (
    id INTEGER PRIMARY KEY CHECK ( id = 1 ),
    source_modified_at TIMESTAMPTZ,
    synced_at TIMESTAMPTZ,
    CHECK ( (source_modified_at IS NULL) = (synced_at IS NULL) ) -- check da ko je ena vrednost zapisana mora biti nujno tudi druga
);

INSERT INTO satellite_catalog_sync (id) VALUES (1);

--rollback DROP TABLE satellite_catalog_sync