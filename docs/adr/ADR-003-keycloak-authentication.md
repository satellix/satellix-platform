# ADR-003: Using Keycloak for authentication

Status: accepted\
Partially supersedes: ADR-002 (email-only reminders)\
Date: 15-12-2026

## Context

In ADR-002 we decided that an email address would be enough to request a reminder.
Users also need to view their reminder history and cancel upcoming reminders. An email
address alone does not prove that the person making the request owns that address.

## Decision

We are keeping both microservices and using Keycloak for registration, login and email verification.
The web application will use OpenID Connect to sign users in. The satellite tracking and prediction
service will remain public.

The notification service will validate the access token and use its issuer and subject to identify
the user. Users can only view their own reminders and cancel those still scheduled.
To create a reminder, they need a verified email address, which the service will read from the token.

## Consequences

\+ Users can manage all their reminders with one account\
\+ We can enforce the limit of 5 active reminders per user\
\+ No need to build a separate user management microservice

\- Users have to sign in to manage reminders\
\- We have to deploy and configure Keycloak and its database
