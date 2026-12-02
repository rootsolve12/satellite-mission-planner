# Satellite Mission Planning & Ground Station Management

**Predict → Schedule → Evaluate → Monitor.** An interactive satellite-to-ground contact planning and **simulation** platform with a Java backend and a standalone browser edition.

## Project goal

**Build a reproducible mission-planning workspace that converts orbital elements, ground-station geometry, mission priorities, and resource constraints into explainable satellite contact schedules.** Operators can compare scheduling approaches, explore RF feasibility, visualize predicted tracks, review synthetic monitoring, and export plans.

This software is intended for education, prototyping, and engineering evaluation—not certified flight operations, live satellite command/control, or guaranteed RF performance.

**[Read the complete project goals, feature explanations, implementation status, and remaining roadmap](docs/PROJECT_GOALS.md).**

**Development status:** Recent features are implemented on `develop/pass-boundary-refinement` and proposed in [PR #2](https://github.com/rootsolve12/satellite-mission-planner/pull/2). The `main` branch and externally hosted demo must not be assumed to include those changes.

### At a glance

| Capability | Purpose |
| --- | --- |
| Satellite registry and CelesTrak import | Manage TLE-based satellite models and their epoch freshness |
| Orbit and pass prediction | Estimate satellite position, AOS/LOS and viewing geometry |
| Ground station and antenna configuration | Define geographic assets and communication constraints |
| Greedy and weighted scheduling | Compare priority-first resource allocation with a bounded airtime optimization mode |
| Global map and contact timeline | Understand ground tracks, pass opportunities and allocations |
| RF and Doppler estimates | Experiment with approximate signal loss, link margin and carrier frequency shift |
| Simulated monitoring and reports | Replay artificial telemetry and export planning history |
| Tests and local deployment | Verify Java, frontend, Docker and HTTP workflows |



## Demo (legacy hosted deployment)

The externally hosted demo is an older, separately deployed build; it has **not** been verified to include the new development-branch features.

[Open the existing interactive demo](https://orbit-operations-mission-demo.exuberantkangaroo.chatgpt.site)


The interface uses a locally bundled Earth-horizon and orbital-grid background. It includes a global ground-track map, antenna allocation timeline, editable missions and ground stations, maintenance windows, conflict reasons, schedule CSV export, and telemetry replay.

1. Open the Overview: a 24-hour sample schedule is generated automatically.
2. Use Mission planning → Register mission to add a satellite, or Edit mission to change a priority. Save and recalculate to compare allocation winners.
3. Use Ground stations → Register station to add a ground facility, or configure an existing station to change antenna capacity, frequency bands or minimum elevation; add maintenance to block a station.
4. Use Pass schedule to filter conflicts or scheduled passes and select a contact.
5. In Monitoring, play or scrub the orbital replay and inspect the selected session.
6. Use Reports to inspect saved planning outcomes, station utilization and mission allocation counts. Record simulated telemetry snapshots from Monitoring, then export history as JSON.
7. Reset demo restores the sample configuration. Reports retain the last 25 plans and 100 telemetry snapshots.

The sample uses three mission identities on the historical Vanguard reference orbit to make resource competition visible. Stations are Chennai, Canberra and Madrid. Start at **28 June 2000** to match the supplied orbital elements. These are demonstration missions, not live satellite operations.


## Development-branch capabilities (not yet released)

- **Refined pass boundaries:** detect crossings with 20-second visibility samples, then bisect bracketed AOS/LOS crossings to a sub-second interval in both Java/Orekit and browser/satellite.js engines. Predictions are still model dependent and are **not** certified.
- **CelesTrak GP import:** in **Mission planning → Register mission/Edit mission**, enter a NORAD catalog number and select **Import TLE**. The Java application serves a fixed-origin `GET /api/catalog?noradId=25544` endpoint; the browser-only demo connects directly to CelesTrak if CORS/network policy permits. Incoming TLEs are checked for their catalog number and checksum. Imported elements are **not** telemetry. The client selects the matching orbital epoch as the proposed planning start. A TLE age warning appears when the selected date differs from the epoch by over 14 days.
- **Catalog limits and caching:** classic TLE records only support NORAD IDs 1–99999; newer six-digit objects require OMM support that is not implemented here. Java catalog replies are cached in memory for two hours, browser replies in localStorage for two hours. This reduces repeated requests and follows CelesTrak's one-download-per-update guidance. Importing still requires internet access; normal simulation works offline.
- **Weighted scheduling:** Overview and Pass schedule offer a **Scheduling mode** selector: the existing priority-first baseline, or a weighted-contact-airtime objective. The new Java `POST /api/optimize` endpoint and browser engine use exact search within conflict components of no more than 18 candidate windows and deterministic greedy fallback otherwise. Both enforce satellite double-booking, antenna overlap, frequency compatibility and station maintenance, but do **not** model setup time, partial passes or antenna slew. The weighted objective may prefer two lower-priority contacts over a short high-priority one; it is not a globally optimal mission operations solver.
- **RF feasibility panel:** in **Monitoring**, select a communication pass and vary frequency, TX power, antenna gains, assumed losses and receiver threshold. A midpoint slant range, Doppler estimate and Friis free-space received-power estimate are displayed. Values are what-if calculations **not** true receiver measurements; the model omits path fading, antenna pointing, atmospheric losses, system noise temperature, coding gain and polarization.
- **Tests:** pure catalog parsing, malformed responses, RF inverse-square scaling and orbital range checks supplement the existing Java and TypeScript regression suites.

The publicly hosted demo is a separate deployment and is **not** automatically updated when a GitHub feature branch changes.

### Planned but not yet implemented
Globally optimal scheduling with a general constraint solver, partial contacts and antenna slew constraints, modern OMM for six-digit IDs, role-based authentication, actual live spacecraft telemetry, and operations-grade RF and orbit accuracy validation remain outside this development increment.

## Run locally in Docker

Run `docker compose up --build` and visit `http://127.0.0.1:8080`.
This builds the React frontend, runs frontend and Java tests, and packages the Spring Boot JAR in a multi-stage Docker build. The Compose port is deliberately bound only to `127.0.0.1`; do **not** expose this unauthenticated demo to the public internet. H2 configuration and history persist in the named `mission-planner-data` volume.

## Run the executable

Install Java 17+, download and extract the ZIP from Releases, and open `run.bat` on Windows or execute `sh run.sh` on macOS/Linux. Visit http://localhost:8080. No Node, Maven or external database is required to run the JAR.

Configuration persists in the local `data/` directory. Use Reset demo to restore the sample network. Keep the terminal open; Ctrl+C stops the service.

## Architecture

| Capability | Java application | Hosted browser demo |
| --- | --- | --- |
| Frontend | React + TypeScript, served by Spring Boot | Same React interface, static hosting |
| Orbit engine | Orekit TLE propagation | satellite.js SGP4/SDP4 |
| Scheduling | Priority-first plus bounded weighted-airtime alternative | Same two strategies in browser |
| Configuration | Durable embedded H2 database | Browser localStorage |
| Ground tracks | satellite.js in the interface | satellite.js in the interface |
| Telemetry | Synthetic replay in interface | Synthetic replay in interface |

The browser demo works independently of the Java server. It is an interactive implementation, not prerecorded screenshots. Local browser changes stay in that browser. Java changes are saved through the REST API.

## Scheduling rules

Sort communication windows by descending mission priority, then AOS and mission name. Allocate the first compatible available antenna for the entire pass. Reject frequency incompatibility, station maintenance, antenna overlaps and simultaneous station use by the same mission. Intervals are half-open, allowing back-to-back bookings. Rejections expose the reason behind each decision. This is a deterministic greedy heuristic, not a globally optimal solver.

## Build

Prerequisites: Java 17+, Maven 3.9+, Node 20.19+ or 22.12+.

```sh
sh build.sh
java -jar target/satellite-mission-planner-2.1.0.jar
```

For the standalone browser edition:

```sh
cd frontend
npm ci
VITE_DEMO_MODE=true npm run build
```

Serve `frontend/dist/` using a static host. For Java, build without `VITE_DEMO_MODE` and copy frontend output into `src/main/resources/static/` (handled by build.sh).

## API

- `GET /api/config` — missions, stations and maintenance.
- `PUT /api/config` — validated configuration replacement.
- `GET /api/plan?start=2000-06-28T00:00:00Z&hours=24` — predicted windows and allocation decisions.
- `POST /api/plan` — preview `{config,start,hours}` without modifying saved configuration.
- `GET /api/catalog?noradId=25544` — fetch and validate one public classic TLE from CelesTrak (network required; catalog limit 99999).
- `POST /api/optimize` — preview bounded weighted-airtime allocation without modifying saved configuration.
- `GET /api/history` / `PUT /api/history` — bounded plan reports and telemetry log.
- `GET /api/monitor?time=2000-06-28T01:00:00Z` — propagated positions and synthetic telemetry.

## Model boundaries

Visibility uses 20-second sampling with bounded bisection refinement of AOS/LOS crossings. Peak elevation and other values remain approximate; windows at the horizon boundary are clipped. The Java frame uses simplified Earth-orientation handling. Browser and Java predictions can differ slightly due to frame and numerical implementations. Updating the TLE requires choosing a matching date. No orbital accuracy certification is claimed.

Battery, temperature and signal are simulated. Signal appears only during a scheduled replay contact. The application does not connect to spacecraft. Frequency bands are compatibility labels. A what-if RF free-space link estimate and Doppler estimate exist on the development branch; full RF engineering, antenna slew, partial contacts, continuous tracking streams, authentication and unbounded operational alert histories are outside this demo. Three sample missions share an orbit intentionally; real missions should have distinct orbital elements. Limits: 20 missions/stations in the Java API, 72-hour plans, 1–10 antennas per station.

## Validation and attribution

Run `npm test --prefix frontend` and `mvn test` for the current test suites. The build script and GitHub Actions run both; exact test counts change as coverage expands.

Java tests cover published Vallado epoch position, visibility generation, conflict-free reservations, priority, boundaries, maintenance, band compatibility and invalid input. Browser engine checks cover prediction, non-overlap, priority changes, maintenance, incompatible bands, ground-track generation and validation. TypeScript and production builds run during verification.

Orekit and Spring Boot: Apache-2.0. React, Vite and satellite.js: MIT. H2: MPL-2.0/EPL-1.0. Dependencies retain their original notices. World outline: Natural Earth public-domain country boundaries via datasets/geo-countries. Leap-second data: https://maia.usno.navy.mil/ser7/tai-utc.dat . Reference TLE: Vallado et al., https://celestrak.org/publications/AIAA/2006-6753/ .
