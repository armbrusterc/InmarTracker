# Release review · v0.28.0-beta.4

This source beta is intended for testing on trusted networks. The dashboard has no login. Do not expose the station directly to the internet.

## Licensing work completed

- Adopted GPL-3.0-only for original work, with [project notices](../NOTICE) and a [dependency inventory](../THIRD_PARTY.md).
- Included the dashboard source download and license viewer. Added license checks for npm and pinned native dependencies.
- Included application and selected upstream source in Docker builds, preserved Debian copyright files and added [source export instructions](Licensing.md).

## Validation history

- In beta.1 the default Docker image passed isolated HTTP and WebSocket checks with no audio worker, mbelib directory or AMBE wrapper source in the final image. The opted-in image passed the same checks with those components present. The build stage downloads the pinned InmarScope archive for both builds.
- A clean macOS source copy passed the basic native build, unit tests and simulated network tests. Reconfiguring the optional build from enabled to disabled in the same directory disabled playback even with a previous executable present.
- The documentation screenshots use simulated data.
- The RTL_TCP station received live P channels. Simulated tests covered receiver timeout, reconnect, release, saved settings and return frequency across restarts. No hardware compatibility claim extends beyond the equipment tested.

## Distribution and validation checklist

- **Sign off on distribution.** Confirm contributor rights, the 4-F1 and 4-F2 survey provenance and provider data restrictions. Retain the upstream notices and review codec considerations for opted-in builds. For any binary or container release, verify the complete matching source and notices for each image digest. Keep source downloads alongside the binaries. See [licensing and distribution](Licensing.md).
- **Repeat the privacy review on the final release artifact.** Exclude credentials, station files, backups, captures, real messages and identifying screenshots. Check author metadata and private infrastructure references before making history public. Use the simulated documentation images.
- **Review network exposure.** The default Compose configuration binds to loopback. LAN mode is for trusted viewers only. There is no general login or read-only viewer role. A viewer can change tuning, initiate a confirmed drive movement, change layouts and trigger API spending. Keep remote control and public demonstrations isolated.
- **Validate optional integrations.** The paid providers have simulated response coverage. Verify with authorized test accounts before claiming live compatibility. FlightAware Personal pacing and HTTP 429 recovery have passed simulated tests. Verify account-wide usage when sharing a key with other applications. Check the chosen driver's actual sample throughput and the drive's behavior on each supported hardware configuration.

## Validation scope

| Path | Validation history across betas |
| --- | --- |
| Native macOS | Clean basic CMake build, unit tests and simulated network tests. Optional drivers depend on host libraries. |
| Docker | Linux container build, decoder tests, isolated HTTP startup and backup restore into a new station volume. |
| Browser | Simulated station screenshots and settings tests. Dashboard operation on the station LAN. |
| Windows and native Linux | Instructions provided. Clean hardware validation on each platform is outstanding. |
| Real RF | A working station is evidence for its configuration only. It does not establish compatibility with every radio, rate or satellite. |

For each release, repeat the [native checks](Native-Installation.md#build-and-verify) and [Docker setup](Docker-Installation.md#build-and-start) from clean source. Exercise first-time configuration, loss and restoration of reception, browser reconnection, backup recovery and an update with an existing volume. Check the version in the browser against [package.json](../package.json) and [the changelog](../CHANGELOG.md).
