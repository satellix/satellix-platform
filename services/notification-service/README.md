# notification-service

This Quarkus service defines the [reminder API](notification-api/src/main/openapi/openapi.yaml).
The endpoints require authentication. The resource methods currently return HTTP 501
until reminder management is implemented.

Run all commands from `services/notification-service` with JDK 25. For development,
start Docker so Quarkus Dev Services can provide local dependencies.

## Running the application in dev mode

On a fresh checkout or after changing the services or persistence modules, install
them in the local Maven repository. Then start the API in dev mode.

```sh
./mvnw -pl notification-services -am install -DskipTests
./mvnw -pl notification-api quarkus:dev
```

For subsequent starts, run just the second command. Open the
[Dev UI](http://localhost:8081/q/dev-ui/) or [Swagger UI](http://localhost:8081/q/swagger-ui/).

## Verifying the build

Run the same build checks as CI. This service currently has no automated tests.

```sh
./mvnw clean verify -DskipITs=false
```

## Packaging and running the application

The application can be packaged using:

```shell script
./mvnw package
```

It produces the `quarkus-run.jar` file in the `notification-api/target/quarkus-app/` directory.
Be aware that it’s not an _über-jar_ as the dependencies are copied into the `notification-api/target/quarkus-app/lib/` directory.

The application is now runnable using `java -jar notification-api/target/quarkus-app/quarkus-run.jar`.

If you want to build an _über-jar_, execute the following command:

```shell script
./mvnw package -Dquarkus.package.jar.type=uber-jar
```

Run the _über-jar_ with `java -jar notification-api/target/*-runner.jar`.

## Building the JVM container image

Run `./mvnw package` with the default packaging first. Use `notification-api` as the
Docker build context because it contains both `target/quarkus-app/` and `.dockerignore`.

```sh
docker build -f notification-api/src/main/docker/Dockerfile.jvm -t quarkus/notification-service-jvm notification-api
```

## Creating a native executable

You can create a native executable using:

```shell script
./mvnw package -Dnative
```

Or, if you don't have GraalVM installed, you can run the native executable build in a container using:

```shell script
./mvnw package -Dnative -Dquarkus.native.container-build=true
```

You can then execute your native executable with: `./notification-api/target/notification-api-1.0-SNAPSHOT-runner`

If you want to learn more about building native executables, please consult <https://quarkus.io/guides/maven-tooling>.

## Related Guides

- Hibernate ORM ([guide](https://quarkus.io/guides/hibernate-orm)): Object-relational mapping with JPA/Hibernate for
  relational database access
- Messaging - RabbitMQ Connector ([guide](https://quarkus.io/guides/rabbitmq)): Connect to RabbitMQ with Reactive
  Messaging
- Hibernate Validator ([guide](https://quarkus.io/guides/validation)): Bean validation using Hibernate Validator and
  Jakarta Validation annotations
- SmallRye OpenAPI ([guide](https://quarkus.io/guides/openapi-swaggerui)): Generate OpenAPI schemas and serve Swagger UI
  for REST API documentation
- REST Jackson ([guide](https://quarkus.io/guides/rest#json-serialisation)): Jackson serialization support for Quarkus
  REST. This extension is not compatible with the quarkus-resteasy extension, or any of the extensions that depend on it
- OpenID Connect ([guide](https://quarkus.io/guides/security-openid-connect)): Secure applications with OpenID Connect
  and OAuth 2.0 using bearer tokens and authorization code flow
- Scheduler ([guide](https://quarkus.io/guides/scheduler)): Schedule recurring tasks and periodic jobs using cron
  expressions or fixed intervals
- Mailer ([guide](https://quarkus.io/guides/mailer)): Send emails
- Liquibase ([guide](https://quarkus.io/guides/liquibase)): Handle your database schema migrations with Liquibase
- JDBC Driver - PostgreSQL ([guide](https://quarkus.io/guides/datasource)): Connect to the PostgreSQL database via JDBC
