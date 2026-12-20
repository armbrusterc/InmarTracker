# InmarTracker releases

## 0.28.0-beta.4 · Source beta

### What's new

- Fixed a SafetyNET decoder error that could reject every EGC fragment. The native STD-C decoder now identifies the transmitting station correctly and joins paired fragments. Live reception confirmed complete warnings and search-and-rescue broadcasts.
- Plot reported positions from SafetyNET text alongside the broadcast area. Select a rig or a coordinate to zoom. Positions are unverified and may describe past events. Do not use this display for navigation or distress watch.
- Sort monitoring tables by column or reception order. Shared receiver actions now use in-app confirmations and notifications.
- Track Aero frequency drift, apply a manual PPM correction, or let the station adjust 600 and 1,200 bps decoders automatically while keeping high-speed channels running.
- Monitor receiver throughput and decoder health. A watchdog reconnects stalled streams. Network Pluto receivers gain buffered acquisition options.
- Use manual aim assist with large signal indicators, audio feedback and optional browser sensors.

### Upgrading

Back up the station before updating. Keep the same Compose project, station volume and local settings. Rebuild with `docker compose up -d --build --wait` from your existing installation directory after updating the source. Reception pauses during replacement and in-memory history can reset. Previously discarded EGC packets cannot be recovered. Keep the unauthenticated dashboard on a trusted network.

## 0.28.0-beta.3 · Source beta

### What's new

- Docker now names the container `inmartracker`. Set `INMAR_CONTAINER_NAME` to choose a different name.
- Set `INMAR_BIND_IP=0.0.0.0` in `.env` to publish the dashboard on all IPv4 interfaces. Localhost remains the default. The existing fixed LAN address option is still available.
- The Linux RTL_TCP service installer now accepts `0.0.0.0` for receivers whose address changes. This setting is separate from the dashboard binding.
- New copy-and-paste instructions cover Docker and native installation on Windows, macOS, Ubuntu and Debian.

### Upgrading

Back up your station first. Keep the same Compose project name and volume to reuse your settings. Rebuilding interrupts reception and can clear in-memory messages. For wildcard access, remove the fixed-address Compose override and its `INMAR_LAN_IP` setting. The dashboard has no login and can operate connected equipment. Restrict access to trusted clients.

## 0.28.0-beta.2 · Source beta

- Receive Inmarsat-C directly from the SDR with the native STD-C decoder. Inspect network signalling, decode supported SafetyNET broadcasts and view addressed areas. No SatDump installation is required.
- Track MES terminals and associate vessels manually or through imports. The station stores the registry in SQLite.
- Switch between Broadband, Aero and STD-C workspaces. Stack panels, choose columns per row and save layouts for other viewers.
- Inspect Aero, FANS and voice diagnostics alongside STD-C counters.

Back up the station before upgrading. Native installations require Node.js 22.13 or newer. Existing layouts remain available. Use **Panels → Reset layout** to try the new defaults. A single narrowband receiver may need retuning when switching services. SafetyNET reception can be incomplete. Do not rely on it for navigation or distress monitoring.

## 0.28.0-beta.1 · Source beta

Docker with a network receiver is the recommended starting point. Native macOS builds have been tested. Native Windows and Linux hardware support remains experimental. Back up existing stations before upgrading.

- Make voice support optional and disabled by default in Docker and native builds.
- Remember receiver presets, active reception, profile and return frequency across restarts. Add a Linux RTL_TCP boot service installer.
- Pace FlightAware background checks and share a persistent 10-attempt rolling minute across all viewers, with automatic HTTP 429 recovery.
- Adopt GPL-3.0-only, retain third-party notices and preserve survey license metadata.
- Offer matching client source and license texts from the dashboard.
- Include native build inputs and a Debian package inventory in Docker, check dependency notices and provide source export tooling.

## 0.27.0

- Add an illustrated first-run guide, platform and receiver setup, operating instructions, backup recovery and a release checklist.
- Cache directory identities for 90 days, expire FlightAware routes at estimated arrival, and request positions only in aircraft details.
- Add a persistent monthly cost estimate and spending limit for paid flight requests.

## 0.26.0

- Add optional FlightAware and Flightradar24 fallbacks with local key management, background opt-in and a shared rolling request cap.

## 0.25.1

- Persist aircraft enrichment results, public lookup expiry times and the rolling ADS-B request budget across server and container restarts.

## 0.25.0

- Run automatic aircraft enrichment on the station without connected viewers. Share cached results and manual refreshes across the dashboard.

## 0.24.1

- Check the entire aircraft list in the background, show progress and searchable public matches, and reuse results when opening details.

## 0.24.0

- Add an optional Auto enrich switch for recent and selected aircraft, with a manual lookup reserve.

## 0.23.0

- Add on-demand aircraft directory, recent ADS-B reports and callsign-based route estimates.

## 0.22.0

- Retain the last 150 nonempty ACARS messages per aircraft on the station. Load details on demand for each viewer.

## 0.21.1

- Keep aircraft details open as new packets arrive, including when the selected aircraft leaves the recent list.

## 0.21.0

- Add console-style headings and hover, focus and tap help for every dashboard pane.
- Recognize the configured Docker LAN host during rotctl checks. Show local client warnings at confirmation and explain pointing holds.

## 0.20.0

- Add Docker Compose, native decoder builds, persistent station storage, an optional LAN listener, and a one-time native station importer.

## 0.19.0

- Click tracker markers or channel rows to filter recent packets by source independently on each viewer.

## 0.18.1

- Mask saved coordinates by default in the station summary and settings. Click to reveal or hide them.

## 0.18.0

- Share named layouts across station viewers, import existing browser saves and keep active selections local.

## 0.17.0

- Resize individual panel heights from their bottom edges or corners.

- Insert panels beside each other, create rows, and save custom row groupings. Added row selectors and a Waterfall + Packets shortcut.

## 0.16.2

- Keep the latest 30 packets with content separately from the latest 30 arrivals.

## 0.16.1

- Hide empty packets by default and keep simultaneous packet rows distinct when filtering.

## 0.16.0

- Automatically test U tracks and save verified P channels to the active satellite profile. Manual diagnostics take priority.
- Allow two stationary arrival readings at the updated target position while the drive retains its commanded setpoint.

## 0.15.0

- Apply the selected satellite plan after confirmed drive arrival, with a point-only option.
- Add a searchable aircraft panel with registration, AES address, explicit flight numbers and associated ACARS messages.
- Display the current Test AERO rate on each tested peak.

## 0.14.0

- Point Discovery Drive at selected above-horizon satellites with explicit confirmation and live interlock feedback. Keep RX tuning separate.

## 0.13.0

- Decode validated ADS-C and CPDLC uplinks through an optional libacars worker and filter them in Packets.
- Resize panel widths independently by row, including saved layouts.

## 0.12.0

- Save named layouts in the browser and switch from the header. Manage saved layouts from Panels.

## 0.11.0

- Resize panels at shared edges and corners, save proportions by arrangement and use full-width stacked FFT and waterfall plots.

## 0.10.0

- Choose visible panels, save custom arrangements locally and separate FFT and waterfall views.
- Sort and filter the full tracker registry and match packet and assignment colors to source P channels.

## 0.9.0

- Synchronize manual trackers and measured peak positions across viewers and import legacy browser selections.
- Reserve per-satellite M, U, P and C numbers across retunes and restarts. Keep C assignment changes separate from frequency identity.

## 0.8.2

- Allow an optional private LAN address alongside localhost for shared dashboard and station control.

## 0.8.1

- Swap panels using drag handles or keyboard selection and remember the grid locally.

## 0.8.0

- Arrange the spectrum, P channels, peaks, C trackers, assignments and packets in a responsive grid with independent scrolling.
- Add C-only and nonempty packet filters. Keep assignment history scrollable and show P-channel timestamps on hover.
- Reduce waterfall allocations, pointer-driven redraws and redundant browser storage writes.

## 0.7.0 · Unreleased

- Measure narrowband IQ timing and modulation on manual and automatic peaks. Show waveform confidence separately from likely service matches and link matching references.

## 0.6.0 · Unreleased

- Track persistent peaks automatically as U markers and label manual selections M. Keep both separate from P channels and assigned C trackers.
- Add bounded in-band AERO tests and show valid signaling counts for each rate.

## 0.5.3 · Unreleased

- Color C-channel waterfall markers, tracker rows and assignment history by the assigning P channel.

## 0.5.2 · Unreleased

- Match live waterfall markers to numbered AERO cards by color. Hover for a frequency guide or select a marker to focus the card.

## 0.5.1 · Unreleased

- Match repeated system-table IDs and orbital longitudes to current AERO profiles. Show unmatched slots and add matched candidate channels to destination plans.
- Retry XTR and RTL_TCP connections after EHOSTDOWN.

## 0.5.0 · Unreleased

- Add six InmarScope profiles, explicit receiver tuning and separate per-satellite history.
- Read control-channel system tables, retain advertised frequencies locally and check new candidates with 600 and 1200 bps decoders.
- Build native decoder subbands around the requested carriers.

## 0.4.0 · Unreleased

- Add native RTL_TCP reception with automatic retry, gain control and PPM correction.
- Keep the original center across voice retunes and browser reloads. Show Return by both receiver controls and C trackers.

## 0.3.0 · Unreleased

- Configure coordinates, ground altitude and antenna height locally. Use manual pointing or enable Discovery Drive.
- Cache Inmarsat and Alphasat elements and list satellite angles, range and visibility by station.

## 0.2.1 · 2026-12-15

- Estimate a shared MSK frequency offset at stream startup from three or more matching 600 bps peaks. Apply it to the digital downconverters and display it above the P channel cards. This leaves the receiver LO and nominal assignment frequencies unchanged.

## 0.2.0 · 2026-12-15

- Added a SoapySDR receive worker, presets for Pluto, HackRF and USB RTL-SDR, and access to additional installed local drivers.
- Kept XTR1 as the default network receiver with the original 2.4 MS/s protocol.
- Adapted sample conversion, FFT length, decoder resampling, bandwidth checks, voice tuning and tracker positions to the selected sample rate.
- Added the server version and short Git revision to the console heading. The Node manifest supplies the release version to CMake and the server.
- First tagged release. Hardware validation covers the network XTR. Tests with other rates use simulated inputs and resampled IQ.

## 0.1 · Local prototype

- Live spectrum and waterfall, manual trackers and one-time Discovery Drive pointing.
- Classic AERO P monitoring, automatic C trackers, packet display, audio monitor and receiver reconnection.
