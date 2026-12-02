# Project Goal, Feature Guide & Development Status

**Project:** Satellite Mission Planning & Ground Station Management  
**Target:** A reproducible, interactive *mission planning and simulation* platform for learning, prototyping, and testing satellite-to-ground contact scheduling. It is **not** a certified flight operations or spacecraft command-and-control system.

## Primary goal

Turn satellite orbital elements, a network of ground stations, and mission resource constraints into a **transparent, explainable communication plan**. An operator should be able to:

1. Register satellites and ground stations, using supplied or imported orbital elements.
2. Predict ground-station visibility windows and inspect the underlying geometry.
3. Allocate communication windows to compatible station antennas without conflicting reservations.
4. Compare a simple priority scheduler with a weighted-airtime scheduler.
5. Evaluate approximate RF feasibility, review contact schedules on interactive maps and timelines, and replay **synthetic** telemetry.
6. Export plans and reports, reproduce tests, and run the application locally.

**Out-of-scope for this version:** real spacecraft commands, certified collision or orbit predictions, uninterrupted live tracking, regulatory-grade RF engineering, or a publicly exposed multi-user production service.

## Feature guide

**Status vocabulary:** *Implemented* means source code exists on the development branch and relevant build/test checks have passed; it does not mean field validation. *Partial* means a working limited version exists. *Planned* means the complete feature has not been implemented. The separately hosted demo may still run an older build.

| Feature | What the feature does | Status on development branch | Limitations |
| --- | --- | --- | --- |
| Mission dashboard | Summarizes configured missions, ground stations, accepted contacts and network usage | Implemented | Statistics summarize simulated plans, not actual communications |
| Mission registry | Adds, edits, filters and removes satellite missions; assigns priority and frequency band | Implemented | Java API limits registry size to 20 |
| Ground-station registry | Configures station coordinates, antenna count, frequency band and elevation threshold; filters stations | Implemented | Band is a compatibility label; no antenna physical model |
| CelesTrak catalog import | Retrieves classic TLE elements by NORAD ID and populates mission orbital fields | Partial | Five-digit NORAD TLE only; external network/CORS availability varies; 2-hour cache |
| TLE validation and freshness | Verifies line format/checksum and warns when planning time is far from orbital epoch | Implemented | Warnings are advisory, not an orbit-quality guarantee |
| Orbit propagation | Computes satellite positions from two-line elements using Orekit on Java and satellite.js in browser | Implemented | Different frame/numerical handling can produce slightly different results |
| Contact visibility prediction | Estimates acquisition of signal (AOS), loss of signal (LOS), maximum elevation and rising/setting azimuth | Implemented | 20-second samples bracket crossings, refined by bisection; peak elevation remains sampled; no certification |
| Global ground-track map | Draws simulated satellite orbits and ground-station locations | Implemented | Visualization of predicted trajectories, not an external live feed |
| Priority-first scheduling | Assigns full contacts in descending mission priority; rejects antenna collisions, overlapping mission contacts, band mismatch and maintenance | Implemented | Greedy heuristic, not guaranteed optimal |
| Weighted-airtime scheduling | Attempts to maximize priority-weighted allocated contact duration and shows an alternative plan | Partial | Exact search only for conflict components up to 18 windows; larger groups use greedy fallback |
| Antenna allocation timeline | Displays scheduled contact windows and antenna assignments | Implemented | No antenna setup/slew or partial-window constraints |
| Maintenance windows | Blocks station use during configured downtime | Implemented | Applies to whole station, not individual antenna |
| Conflict explanations | Shows why a candidate pass was rejected | Implemented | Explanations reflect currently modeled constraints only |
| RF link-budget estimate | Computes midpoint slant range, free-space loss, estimated receive power and margin against a user-specified threshold | Partial | Ignores atmospheric/polarization/pointing losses unless represented manually; not link qualification |
| Doppler estimate | Calculates radial range-rate and approximate carrier frequency shift at midpoint | Partial | Finite-difference, first-order model; not a measured RF signal |
| Mission monitoring | Replays calculated orbital tracks, contact state, and synthetic battery/temperature/signal | Implemented (simulated) | **No actual spacecraft telemetry or command interface** |
| Activity reports | Saves planning summaries and bounded replay snapshots and exports JSON | Implemented | Reports are derived from simulated plans |
| Schedule exports | Exports selected communication passes and outcomes to CSV | Implemented | Export reflects chosen planning mode and filters |
| Data persistence | Retains Java configuration/history in embedded H2; browser demo uses localStorage | Implemented | No shared multi-user data model |
| User interface | Offers responsive panels, station and mission search, modal editing, planning controls and RF what-if analysis | Implemented | Hosted demo must be redeployed separately |
| Automated test/build | Uses Java/JUnit, TypeScript/Vitest and GitHub Actions; packages executable JAR | Implemented | Green CI is not equivalent to field performance certification |
| Container deployment | Builds and tests a multi-stage Docker image; Compose binds the demo to local loopback | Implemented | No public production authentication; keep localhost-only |

## Development goals still open

| Priority | Goal | Definition of done |
| --- | --- | --- |
| P0 | Repeatable deployment and accurate documentation | CI passes for the current head, artifact builds, browser demo deployment verified, README URLs point to the **actual** deployment |
| P1 | OMM orbit catalog support | Supports newer catalog objects beyond 99999 with documented ephemeris/epoch validation and offline tests |
| P1 | Antenna-realistic scheduling | Handles antenna-specific maintenance, setup/slew intervals and partial contacts; tests show non-overlapping valid plans |
| P1 | Scalable scheduling solver | Adds an explicit objective, feasible constraints and benchmark cases; reports optimality or solver gap rather than overclaiming |
| P1 | Numerical validation | Compares reference ephemerides and AOS/LOS against well-defined fixtures, with quantified tolerances and model assumptions |
| P2 | Operations security | Authentication, roles, input limits, audit trail and deployment hardening before any public multi-user exposure |
| P2 | RF engineering depth | Accounts for noise temperature, EIRP, polarization, atmospheric/pointing losses and data-rate/EB/N0 assumptions |
| P2 | Optional ground-station integration | Clearly separates external telemetry ingestion and trusted commands from simulated replay, with authorization and test adapters |
| P2 | Usability/accessibility | Improve mobile layout, keyboard/screen-reader behavior and large-registry workflows; add end-to-end UI coverage |

## Architecture and reproducibility

- **Frontend:** React + TypeScript, Vite, satellite.js; browser demo can run independently of the backend.
- **Backend:** Java 17, Spring Boot REST, Orekit propagation, H2 data storage.
- **Algorithms:** priority-first scheduler plus bounded weighted-airtime search with a documented fallback.
- **Tests:** `npm test --prefix frontend`, `mvn test` and CI build checks.
- **Deployment:** `sh build.sh` then run the packaged JAR, or `docker compose up --build` to run locally at `http://127.0.0.1:8080`.

## How to assess progress

A feature is considered ready for release only when its source is integrated, its tests pass for the same commit, its UI/API workflow has been exercised, and any limitations are documented. No feature is called “live” unless it connects to and validates an actual external data source. **Importing orbital elements is not live spacecraft telemetry.**

The hosted demo referenced in the README is a separate deployment and is **not automatically updated** when this repository changes. Use the executable artifact or local container to inspect features added on this branch until an updated deployment is verified.
