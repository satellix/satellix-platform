# Satellix frontend

A single-page React app for the Satellix platform. It shows a 3D Earth with moving satellites,
lets you search the active-satellite catalog, follow one satellite along its predicted ground
track, find visible passes over a location and create email reminders for them.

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

If a service is not running, the proxy itself answers `502` with an `X-Satellix-Proxy` header. The
UI tags that response `PROXY` and words it "Dev proxy says: … could not reach the satellite
service …", so a missing backend is never mistaken for an error returned by the service.

What to expect from the services today:

- The catalog returns `503` until the first CelesTrak import has run.
- Positions and visible passes return `503` without `SATELLIX_N2YO_API_KEY`.
- Every reminder call returns `401` (no Keycloak token) or `501` (not implemented yet).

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
| Demo identity | Signed out → `401`, unverified email → `403`, verified → success (reminder API in demo mode) |

Other ways to reach specific statuses:

- `404`: in the search bar open **Filters**, type a NORAD ID that does not exist (for example
  `99999`) and press **Open #99999 directly**. (A filtered list only ever returns an empty `200`.)
- `429`: send more than 20 satellite requests within a minute.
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
  auth/auth.ts               getAccessToken(): the single place Keycloak will plug into
  state/                     zustand stores: UI state, demo settings, request log, rate limit
  lib/                       pure functions: sphere maths, pagination, validation, formatting
  components/                shared controls: Field, Pagination, Switch, Segmented
  features/
    globe/                   3D Earth, decorative satellites, selected track, observer pin
    search/                  catalog search bar, filters, results
    satellite/               side panel, details, live track, 3D satellite models
    passes/                  observer location and visible passes
    reminders/               create-reminder dialog and My reminders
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

## Libraries

| Library | Why |
|---|---|
| React 19 + Vite 8 + TypeScript 5.9 | UI, build and type safety. TypeScript 5.9 rather than 7 because `openapi-typescript` and `typescript-eslint` do not support newer versions yet |
| three, @react-three/fiber, @react-three/drei | 3D globe and satellite models as React components |
| @tanstack/react-query | Caching, request cancellation and loading/error state for API calls |
| zustand | Small shared UI state without boilerplate |
| openapi-typescript, openapi-fetch | Types and a typed client generated from the contracts |
| Tailwind CSS 4, lucide-react, @fontsource fonts | Styling, icons and fonts bundled locally (works offline) |
| msw | Demo backend in the browser and the same handlers in tests |
| Vitest, Testing Library | Tests |

## Tests

`npm test` runs without any backend: requests are answered by the same mock handlers as demo mode.
Covered: sphere maths (including the antimeridian and a geostationary track), pagination maths,
validation against contract limits, error normalisation, `Retry-After`, the mock's reminder rules,
and component flows for search, passes, reminders, the request log and demo controls.
The 3D scenes are not rendered in tests (jsdom has no WebGL); their maths is tested separately.

## Known limits

- **No sign-in yet.** Keycloak/OIDC is not connected. `auth/auth.ts` returns no token in live mode,
  so live reminder calls are rejected with `401`. Connecting OIDC means changing that one file.
- **Dev proxy only.** There is no production reverse proxy or container image. A deployment needs
  one (for example nginx) that serves `dist/` and forwards `/api/satellite` and `/api/notification`,
  or CORS enabled on the services.
- **Not in CI.** The GitHub workflow builds only the two services.
- **Demo reminders are kept in memory** and reset when the page reloads.
- **Globe.** A camera flight that passes close to a pole rolls the view quickly. The selected
  satellite is opened from search, not by clicking it on the globe.
- **Not tested against the real services.** See "Verification status" below.

## Verification status

Checked in a headless browser: the demo-mode flows (search, pagination, selection, moving track,
track end and refresh, pick on globe, browser geolocation, passes, reminder `201`/`409`, cancel
`204`, forced `400`–`503`, `404`, `429` banner, client checks on and off) and live mode against
(a) no backend, which gives the proxy `502`, and (b) a throwaway stub that returned `200` for the
catalog, `503` for positions, and an empty-body `401` and `501` for reminders.

Not checked: the real Satellix services. They were not running during development, so the first
live run against them is still to be done.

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
