# Docker installation

Docker is the shortest path to the complete decoder set. Start Docker Desktop in Linux container mode on Windows or macOS, or install Docker Engine and Compose v2 on Ubuntu or Debian. Open a shell in the source directory. Run `docker compose version` and `docker info` before building. Use [the native path](Native-Installation.md) if your radio requires local USB access on Docker Desktop.

## Before the first start

**Network RTL_TCP or Pluto with no existing station** — skip to [Build and start](#build-and-start). For XTR1 or existing settings, import first. Starting the server creates files even if you have never saved a location.

**New XTR1 station** — create `station.json` next to `compose.yaml` with the following content. Replace the example with the bridge's address. Keep an existing station file and add the field instead of overwriting it.

```json
{"rx":"192.0.2.2"}
```

Stop the native server first. From the project directory, before starting
Compose for the first time, run the following with Node.js 22 or later on the host. This sequence also starts the server. After it finishes, skip to the dashboard link below.

```sh
docker compose build
node tools/import-station.mjs
docker compose up -d --wait
```

The importer copies station settings, saved layouts, tracker registry, channel
observations, orbit cache and flight cache into an empty named volume at `/data`. It
refuses to overwrite existing data. The original files remain unchanged.
From then on Docker uses the volume, and the native app uses the original
files. In-memory packets and live RX sessions do not survive server restarts.
Keep the same Compose project name to reuse the same volume.

The importer omits API keys and the setup code. Configure them in the new instance. A previously started volume requires [a separate recovery path](Backup-and-Restore.md#adding-xtr1-to-an-existing-volume).

## Build and start

```sh
docker compose up -d --build --wait
docker compose ps
```

Open <http://127.0.0.1:8787> on the host.
A new station starts idle. Active reception resumes after a restart unless you choose **Release RX** first. Continue with [station configuration](Station-and-Rotator.md) and [receiver setup](SDR-Configuration.md). The non-root container
restarts with Docker unless explicitly stopped. The health check verifies the
HTTP service independently of SDR reception. The build runs the unit and
simulated network tests and includes AERO, libacars, FFT, analysis,
and SoapySDR with RTL-SDR, HackRF and Pluto drivers.

Optional voice support is off by default. To enable it, add `ENABLE_VOICE=true` to the project’s local `.env` file, preserving any existing settings. Run `docker compose up -d --build`. To disable it, set the value to `false` and rebuild the same way. Rebuilding replaces the container and interrupts reception. Follow all applicable laws if you use this feature.

## SafetyNET

The default image builds and runs the [native STD-C decoder](User-Guide.md#safetynet-maritime-broadcasts) from receiver IQ. No separate decoder or Compose override is required.

## Optional SafetyNET input

Use `compose.safetynet.yaml` alongside the existing Compose files to accept
SatDump UDP from the Docker host only. When you are ready to rebuild during
a reception break, for a local-only dashboard run:

```sh
docker compose -f compose.yaml -f compose.safetynet.yaml up -d --build --wait
```

Include `-f compose.lan.yaml` before `-f compose.safetynet.yaml` if you already
use the LAN dashboard. The UDP port remains published only at the host's
`127.0.0.1:9877`; leave it bound there. Set SatDump's `inmarsat_stdc_parser`
UDP sink to that address and port for completed EGC JSON messages.
This does not configure SatDump or retune either receiver.

## LAN and receiver connectivity

For tablet access on a trusted LAN, add the following to the ignored `.env`
file next to compose.yaml, substituting the host's private IPv4 address.
Windows users should set `COMPOSE_FILE=compose.yaml;compose.lan.yaml` instead.

```dotenv
COMPOSE_FILE=compose.yaml:compose.lan.yaml
INMAR_LAN_IP=192.168.1.50
```

Run `docker compose up -d --wait` after changes. Only loopback and the
specified address are published. Docker ignores the native `lan-ip.txt`.
Anyone with access can operate the receiver and drive. Keep this port private.
For local-only access remove both lines and recreate the service.
The drive may report the Docker host as a rotctl client. InmarTracker recognizes
the configured private LAN address and shows a warning during pointing review.
An address alone cannot distinguish applications on the same computer. Close
other control sessions before confirming a move. Other client addresses,
unknown connection status and drive interlocks hold pointing.

The XTR1 bridge, RTL_TCP, Pluto IP URI and optional rotator must be reachable
from the container. Use a LAN IP or resolvable hostname. For services on the
Docker Desktop host, use `host.docker.internal`. The container's loopback
is separate. USB devices are not passed through by default. Use network
inputs on Docker Desktop or the native app for direct USB. On Linux, map
the required device and give the container user its device group permissions.


On the tablet, open `http://192.168.1.50:8787` using your own host address. Safari users can choose **Share → Add to Home Screen** and enable **Open as Web App** when offered.

## Linux USB

For an identified device, create a local override outside the checkout. Replace the example bus, device and numeric group with the values reported by `ls -ln /dev/bus/usb/BBB/DDD`. The container runs as an unprivileged user. The device must grant that group access.

```yaml
services:
  inmartracker:
    devices:
      - /dev/bus/usb/001/004:/dev/bus/usb/001/004
    group_add:
      - "1234"
```

Run `docker compose -f compose.yaml -f /path/to/usb.yaml up -d --build --wait` and use the same flags for management. Explicitly include `-f compose.lan.yaml` if using LAN access with this command. Recheck the device path after reconnecting the SDR. This example requires validation on your Linux hardware.

## Operation

- Check status with `docker compose ps` and `docker compose logs --tail=50`.
- With Node and npm dependencies on the host, run `node tests/docker.mjs`
  with an optional LAN IP argument to check HTTP, WebSocket, layouts and drivers. For an opted-in build, run `ENABLE_VOICE=true node tests/docker.mjs` on a POSIX host.
- Stop with `docker compose stop`. Start again with `docker compose start`.
- [Back up and update the station](Backup-and-Restore.md) before replacing a container.
