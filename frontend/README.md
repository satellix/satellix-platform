# Satellix frontend

A single-page React app for the Satellix platform. It shows a 3D Earth with moving satellites,
lets you search the active-satellite catalog, follow one satellite along its predicted ground
track, find visible passes over a location and create email reminders for them. Users sign in
through Keycloak (OpenID Connect) to create and manage reminders.

HTTP status codes are shown everywhere on purpose: every section has a status badge, errors are
rendered from RFC 9457 Problem Details, and a request log lists every call.

## Run it

You need Node.js 22.12 or newer.

```sh
cd frontend
npm install
npm run dev          # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with the API proxy |
| `npm run build` | Type check and production build into `dist/` |
| `npm test` | Unit and component tests (Vitest) |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint |
| `npm run gen:api` | Regenerate API types from both OpenAPI contracts |

### Live mode (real services)

Start the services as described in the repository README (ports 8080 and 8081). The browser only
talks to the dev server; Vite forwards the calls:

| Browser calls | Forwarded to |
|---|---|
| `/api/satellite/*` | `http://localhost:8080/v1/*` |
| `/api/notification/*` | `http://localhost:8081/v1/*` |

The proxy exists because neither service enables CORS. To use other addresses, copy
`.env.example` to `.env.local` and change `SATELLIX_SATELLITE_API` / `SATELLIX_NOTIFICATION_API`.

The dev server must run on port **5173**: the Keycloak realm only allows sign-in to return to
`http://localhost:5173/`. If the port is taken, `npm run dev` stops with an error instead of
picking another one (`strictPort`). Open the app as `localhost`, not `127.0.0.1`.

If a service is not running, the proxy itself answers `502` with an `X-Satellix-Proxy` header. The
UI tags that response `PROXY` and words it "Dev proxy says: … could not reach the satellite
service …", so a missing backend is never mistaken for an error returned by the service.

What to expect from the services today:

- The catalog returns `503` until the first CelesTrak import has run.
- Positions and visible passes return `503` without `SATELLIX_N2YO_API_KEY`.
- Reminder calls return `401` until you sign in. With a valid token they return whatever
  `RemindersResource` answers (`501` while it is not implemented).

### Sign-in (Keycloak)

Start Keycloak and Mailpit with the compose file in `infra/` (Keycloak on port 8082, Mailpit on
8025). The defaults match `infra/keycloak/satellix-realm.json`, so nothing needs configuring:

| Setting | Default | Meaning |
|---|---|---|
| `VITE_OIDC_AUTHORITY` | `http://localhost:8082/realms/satellix` | Realm address |
| `VITE_OIDC_CLIENT_ID` | `satellix-web` | Public client (no secret, PKCE) |

- **Sign in** (top right) goes to Keycloak's login page, which also links to registration.
- A new account has an unverified email. **Verify email** (account menu or the reminder dialog)
  makes Keycloak send a confirmation link; locally it arrives in Mailpit at `http://localhost:8025`.
- **Sign out** also ends the Keycloak session.

### Demo mode (no backend needed)

Open **Demo controls** in the top bar and switch an API to **Demo**. A built-in mock
(Mock Service Worker) then answers instead of the real service. Each API is switched separately.
Mocked responses are always marked: a "Demo data" badge at the top and a `mock` tag on every
status badge and request-log row.

To start in demo mode by default, set `VITE_DEFAULT_DATA_SOURCE=demo` in `.env.local`.

The mock follows the real services' rules (same validation messages, the 20 requests/minute limit,
the reminder rules from `ReminderService`), but its data is invented: satellite names and NORAD
IDs are real, orbits and passes are simulated.

## Demo controls

| Control | Effect |
|---|---|
| Data source (per API) | Live service or built-in mock |
| Client-side checks | **On:** invalid input is blocked before sending. **Off:** it is sent as-is so the server's `400`/`422` and its field errors are shown |
| Force next response | Makes the next mocked request return `400`, `404`, `409`, `422`, `429`, `500`, `502` or `503` |
| Demo identity | Signed out → `401`, unverified email → `403`, verified → success (reminder API in demo mode; in live mode your Keycloak account is used) |

**Client-side checks and sign-in.** The app knows the service will refuse a reminder call from a
signed-out user (`401`) or, for creating, from an unverified email (`403`). With checks **on** it
does not send such a call and asks you to sign in or verify instead. With checks **off** the call
is sent as-is, so the real status is shown, with the same sign-in or verify action next to it.

Other ways to reach specific statuses:

- `404`: in the search bar open **Filters**, type a NORAD ID that does not exist (for example
  `99999`) and press **Open #99999 directly**. (A filtered list only ever returns an empty `200`.)
- `429`: send more than 20 satellite requests within a minute.
- `401`: sign out (or pick the signed-out demo identity), turn client-side checks off and open
  **My reminders**. `403`: the same with an unverified email, then create a reminder.
- `201` + `Location`: create a reminder. `409`: create the same one again, or a sixth active one.
- `422`: ask to be reminded more minutes ahead than there are until the pass.
- `204`: cancel a reminder in **My reminders**.

## Structure

```
src/
  main.tsx, App.tsx          entry point and layout
  styles/tokens.css          colours, fonts and shared component classes (Tailwind 4)
  api/
    generated/               types generated from the OpenAPI contracts (never edited by hand)
    client.ts                typed HTTP clients; times and logs every request
    problem.ts               one error type for Problem Details, empty-body errors and no response
    queries.ts               React Query hooks, one per API operation
    queryClient.ts           caching defaults (no automatic retries)
  auth/
    auth.ts                  getAccessToken(): the only place the app obtains a token
    session.ts               Keycloak sign-in: code flow with PKCE, token renewal, sign-out
    config.ts                realm address and client ID
    returnState.ts           where the user was before leaving for Keycloak, restored on return
    identity.ts              who the user is for reminders, in live and demo mode alike
  state/                     zustand stores: UI state, signed-in user, demo settings, request log
  lib/                       pure functions: sphere maths, pagination, validation, formatting
  components/                shared controls: Field, Pagination, Switch, Segmented
  features/
    globe/                   3D Earth, decorative satellites, selected track, observer pin
    search/                  catalog search bar, filters, results
    satellite/               side panel, details, live track, 3D satellite models
    passes/                  observer location and visible passes
    reminders/               create-reminder dialog and My reminders
    account/                 account button, sign-in and verify-email prompts
    status/                  status badge, problem card, toasts, request log, rate-limit banner
    settings/                Demo controls
    tracking/                shared hook for the selected satellite's track
  mocks/                     demo backend: fixtures, orbit simulation, request handlers
  test/setup.ts              test environment
```

## How it works

**Contract first.** `npm run gen:api` reads both `openapi.yaml` files and writes TypeScript types
into `src/api/generated/`. The HTTP client is typed with them, so calling an operation or field
that is not in the contract is a compile error. After changing a contract, run the script again.

**Errors.** `api/problem.ts` turns every failure into one `ApiError`:

| Kind | When | Example |
|---|---|---|
| `problem` | The body is Problem Details | `400` with `errors[].pointer`, `404`, `409`, `422`, `429`, `503` |
| `http` | Error status without a usable body | `401` from Quarkus OIDC, `501` |
| `network` | No response at all | Dev server stopped |
| `proxy` | The dev proxy could not reach the service | Backend not started |

Field errors are matched to inputs by the last segment of `pointer`
(`#/query/latitude`, `#/minutesBefore`).

**Request budget.** The satellite service allows 20 requests per minute per IP, shared by all its
endpoints. The app therefore debounces search, caches results, never retries automatically,
does not refetch on window focus, and requests visible passes only when the button is pressed.
The decorative satellites make no requests at all.

Requests are deliberately not aborted. An aborted request has already been counted by the server,
so letting it finish and caching the answer wastes nothing; aborting would also make React's
development StrictMode (which mounts every component twice) send each first request twice.

The "n / 20" meter in the request log is an estimate and counts live requests only. In demo mode it
stays at 0, while the mock still enforces its own 20-per-minute limit and can answer `429`.

**Selected satellite.** Opening a satellite makes two calls: details and positions. The side panel
sends them; the globe only reads the same cached answers and never sends a request itself. The positions
response holds the current position and up to 29 points at 10-second steps, so the marker moves
along the dashed track for 290 seconds in real time. The contract forbids polling; when the track
ends, **Refresh** requests a new one.

**Globe.** The Earth mesh never rotates; the camera moves around it. That keeps one fixed mapping
between latitude/longitude and 3D points (`lib/geo.ts`). Points along the track are interpolated
as vectors on the sphere, which is what makes tracks across the ±180° meridian work. Orbit heights
are drawn on a compressed scale (the panel says "not to scale"): at true scale the ISS would sit
almost on the surface and geostationary satellites far out of view.

**Reminders.** The request copies the pass times and elevation from the selected pass unchanged
and sends exactly the observer coordinates used for the passes query, because the service treats
"same satellite, same coordinates, same start time" as a duplicate.

**Sign-in.** The app uses the OpenID Connect Authorization Code Flow with PKCE (ADR-003):

1. `signIn()` sends the browser to Keycloak. The library creates a random *code verifier* and
   puts only its SHA-256 hash (the *code challenge*) in the address.
2. After login Keycloak returns to `http://localhost:5173/?code=…&state=…`.
3. Before the first render, `startSession()` exchanges the code for tokens and sends the verifier
   along. A stolen code is useless without it, which is why a browser app needs no client secret.

Things worth knowing:

- **Access token, not ID token.** The API gets the access token; its audience (`aud`) is
  `notification-api`, which the service checks. The ID token is only read for the name, email and
  `email_verified` shown in the UI.
- **State across the redirect.** Sign-in reloads the page, and the realm allows only the exact
  return address, without query parameters. The search, the selected satellite and the pass being
  reminded about are therefore handed to the library as `state` and restored on return, so the
  chosen pass is waiting in the dialog.
- **Token renewal.** Access tokens live 5 minutes. Before a reminder call, a token with less than
  30 seconds left is renewed with the refresh token (once, even for parallel calls). If that
  fails, the user is signed out and told so. There is no background renewal.
- **Storage.** Tokens are kept in `sessionStorage` by the library: they survive a reload but not
  closing the tab. Script injected into the page (XSS) could read them; that is the accepted cost
  of a browser-only login and the reason access tokens are short-lived.
- **Per-user cache.** The signed-in user's ID is part of the reminder cache key, and cached
  reminders are dropped on sign-out.
- **Demo mode** never uses the real token: the mock gets a made-up demo token, and the account
  button shows the demo identity.

## Libraries

| Library | Why |
|---|---|
| React 19 + Vite 8 + TypeScript 5.9 | UI, build and type safety. TypeScript 5.9 rather than 7 because `openapi-typescript` and `typescript-eslint` do not support newer versions yet |
| three, @react-three/fiber, @react-three/drei | 3D globe and satellite models as React components |
| @tanstack/react-query | Caching and loading/error state for API calls |
| zustand | Small shared UI state without boilerplate |
| openapi-typescript, openapi-fetch | Types and a typed client generated from the contracts |
| oidc-client-ts | OpenID Connect code flow with PKCE. Standard OIDC rather than the Keycloak-specific `keycloak-js`, which restores sessions through a hidden iframe that needs a second return address |
| Tailwind CSS 4, lucide-react, @fontsource fonts | Styling, icons and fonts bundled locally (works offline) |
| msw | Demo backend in the browser and the same handlers in tests |
| Vitest, Testing Library | Tests |

## Tests

`npm test` runs without any backend: requests are answered by the same mock handlers as demo mode.
Covered: sphere maths (including the antimeridian and a geostationary track), pagination maths,
validation against contract limits, error normalisation, `Retry-After`, the mock's reminder rules,
sign-in (session start, token renewal, return state, sign-out, with the OIDC library faked),
and component flows for search, passes, reminders, the account button, the request log and demo
controls.
The 3D scenes are not rendered in tests (jsdom has no WebGL); their maths is tested separately.

## Known limits

- **Sign-in is local-development only.** The realm allows one return address
  (`http://localhost:5173/`). Another host or port needs it added to the client's redirect URIs
  and web origins in the realm.
- **Sign-out returns to the start page**; the search and selected satellite are not restored.
- **Keycloak requests are not in the request log.** It lists calls to the two Satellix APIs only.
- **Dev proxy only.** There is no production reverse proxy or container image. A deployment needs
  one (for example nginx) that serves `dist/` and forwards `/api/satellite` and `/api/notification`,
  or CORS enabled on the services.
- **Not in CI.** The GitHub workflow builds only the two services.
- **Demo reminders are kept in memory** and reset when the page reloads.
- **Globe.** A camera flight that passes close to a pole rolls the view quickly. The selected
  satellite is opened from search, not by clicking it on the globe.
- **Reminders are not tested against the finished service.** See "Verification status" below.

## Verification status

Checked in a headless browser: the demo-mode flows (search, pagination, selection, moving track,
track end and refresh, pick on globe, browser geolocation, passes, reminder `201`/`409`, cancel
`204`, forced `400`–`503`, `404`, `429` banner, client checks on and off) and live mode against
(a) no backend, which gives the proxy `502`, and (b) a throwaway stub that returned `200` for the
catalog, `503` for positions, and an empty-body `401` and `501` for reminders.

Sign-in was checked in a headless browser against the real Keycloak from `infra/` (26.8.4) with
a throwaway user: registration, login, return to the same search and satellite, the chosen pass
waiting in the dialog, email verification through Mailpit (link opened in a new tab), renewal of
an expired token, an invalid refresh token ending the session, sign-out ending the Keycloak
session, and Keycloak being unreachable. The issued access token was verified against the realm's
keys and had the issuer, `aud: notification-api` and `sub` that the service's settings require.

Not checked: a reminder call accepted by the real notification service. The instance running
during development answered `401` to that token, sent directly and through the dev proxy, and
`RemindersResource` still returns `501` for every operation. Creating, listing and cancelling
reminders with a real token is therefore still to be confirmed once the service is finished.

## Assets

Earth textures in `public/textures/`:

| File | Taken from |
|---|---|
| `earth-blue-marble.jpg`, `earth-night.jpg`, `earth-topology.png`, `earth-water.png`, `night-sky.png` | `example/img` of [three-globe](https://github.com/vasturiano/three-globe) (repository licence: MIT) |
| `earth-clouds.png` | `examples/textures/planets/earth_clouds_1024.png` of [three.js](https://github.com/mrdoob/three.js) (repository licence: MIT) |

Neither repository states the original source of these images. They look like NASA Blue Marble
derivatives, but that has not been confirmed. Check the origin and terms before a public
deployment, or replace the files.

## AI disclosure

This frontend was written with an AI assistant (Claude Code) from the project owner's
specification and reviewed design decisions: the code, tests and this README. Disclose this in
the pull request, as the course rules require.
