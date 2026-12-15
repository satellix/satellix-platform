# ADR-004: Using RabbitMQ for one-way communication between microservices

Status: accepted\
Date: 15-12-2026

## Context

The web application already has the forecast when a user selects a pass. Fetching it again
for each reminder would use more of our limited N2YO quota. We still need to handle satellites
that leave the active catalog after users have scheduled reminders.

## Decision

The web application will call both REST APIs. It will submit the selected pass details,
including the satellite name, end time and maximum elevation, to the notification service.
The service will validate the request locally and schedule the reminder without calling the
prediction service. Users can only schedule reminders for their own verified email address.

After a successful catalog update, the prediction service will publish a
`SatelliteRemovedFromCatalog` event to RabbitMQ for each removed satellite. The notification
service will trust the event, cancel scheduled reminders for that satellite created before
the removal and notify the affected users by email.

## Consequences

\+ Creating a reminder from an existing forecast uses no additional N2YO quota\
\+ The catalog import can finish even when the notification service is unavailable

\- Users can submit incorrect or outdated pass details\
\- A delayed removal event can cancel an older reminder even if the satellite has returned\
\- We have to run RabbitMQ, retry failed publications and handle duplicate events
