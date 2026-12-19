![Satellix](media/banner.png)

# Satellix

### Overview

Satellix tracks satellites and predicts when they will be visible from a chosen location.

### Services

**Satellite Tracking and Prediction Service** (implemented)

The public [REST API](services/satellite-tracking-and-prediction-service/satellite-api/src/main/openapi/openapi.yaml)
lets users search the active satellite catalog, view a satellite's current position and ground
track, and find upcoming visible passes. The service imports the catalog from CelesTrak and
retrieves positions and predictions from N2YO.

**Notification Service** (API contract and project skeleton)

The [reminder API contract](services/notification-service/notification-api/src/main/openapi/openapi.yaml)
defines four operations. The endpoints currently require authentication and return HTTP 501
when a request reaches the resource. Reminder scheduling and delivery are planned.

Users will sign in through Keycloak and choose how many minutes before a pass they want to
receive a one-time email reminder. The pass must start within the next 10 days. Each user can
have up to 5 active reminders, one per satellite, location and exact start time. Users can
review their history and cancel upcoming reminders. To change one, they cancel it and create a new one.

The service will schedule reminders from the pass details submitted by the web application
and send them to the user's verified email address. This avoids a second N2YO request.
If a satellite leaves the active catalog, the prediction service will publish a removal event
through RabbitMQ. The notification service will cancel pending reminders created before the
removal and notify the affected users.

### Running the prediction service locally

You need JDK 25 and a running Docker environment for PostgreSQL Dev Services.
Set the `SATELLIX_N2YO_API_KEY` environment variable to enable positions and visible passes.
Catalog searches and the automated tests work without an N2YO key.

From the repository root, run

```sh
cd services/satellite-tracking-and-prediction-service
./mvnw -pl satellite-services -am install -DskipTests
./mvnw -pl satellite-api quarkus:dev
```

In development the daily import is disabled. On a fresh database, open the scheduler in
[Quarkus Dev UI](http://localhost:8080/q/dev-ui/) and trigger `satcat-import` once.
The [satellite catalog](http://localhost:8080/v1/satellites) returns HTTP 503 until the first
import succeeds.

### Running the notification service locally

Follow the [notification service setup instructions](services/notification-service/README.md#running-the-application-in-dev-mode)
to install its Maven modules and start Quarkus on port 8081.

### Tests

Run the following command separately in `services/satellite-tracking-and-prediction-service`
and `services/notification-service`. The notification service currently has no automated
tests, so this check verifies that the project builds.

```sh
./mvnw clean verify -DskipITs=false
```

### Team

I (Matevž Kovačič) am the sole team member and own both microservices.

### Documentation

For technical details, architecture, and API specifications, see the [project documentation](/docs/).
