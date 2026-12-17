# Back up, restore and update

Use a private destination outside the repository. The backup can contain exact location, receiver and drive addresses, cached flight results, the setup code and an **unencrypted provider API key**. Keep access restricted. Do not attach it to an issue.

## What survives a restart?

| Saved in station storage | Held in memory |
| --- | --- |
| Location, drive configuration, named layouts, tracker IDs and learned channels | Live samples, packet and assignment history, per-aircraft messages |
| Orbit cache, aircraft lookup cache, usage counters and provider settings | Pending tuning and voice playback |
| Terminal IDs, station associations, packet counts and the latest 150 events per terminal | STD-C packet log and SafetyNET inbox |
| Receiver presets, active RX preference, profile and return center | Unsaved edits |

A restore recovers settings and cached results. Aircraft rows reappear when aircraft are heard. A browser's current panel arrangement may be local to that browser. Save a named layout to share it.

## Back up Docker

From the Compose project directory, stop playback and release the receiver. Wait for any drive movement to finish. Use a **new** backup directory. The example assumes its parent directory is private.

```sh
docker compose stop
docker compose cp inmartracker:/data/. ../station-backup
docker compose start
```

Verify that `../station-backup/flight-admin.txt` exists without printing its contents. A configured station should also have `station.json`. Save your private `.env` separately if using LAN access. The Compose project name determines the volume name. Avoid `docker compose down -v`, which deletes it.

## Restore into a fresh Docker project

Use a clean source directory, a new project name and a backup in the adjacent `station-backup` directory. Stop the original instance before using its port or devices. Run these commands before first startup of the replacement. The copy refuses to overwrite any existing station data. The example uses a POSIX shell on macOS or Linux. Windows users can use WSL with Docker integration.

```sh
docker compose build
docker compose run --rm --no-deps -T -v "$PWD/../station-backup:/restore:ro" inmartracker node -e '
const fs=require("node:fs")
if(fs.readdirSync("/data").length) throw Error("Destination is not empty")
if(!fs.existsSync("/restore/flight-admin.txt")) throw Error("Check backup directory")
for(const item of fs.readdirSync("/restore",{withFileTypes:true})){
  if(!item.isFile() || item.name.startsWith(".") || item.name.endsWith(".tmp")) continue
  const source=fs.readFileSync("/restore/"+item.name)
  fs.writeFileSync("/data/"+item.name,source,{flag:"wx",mode:0o600})
}'
docker compose up -d --wait
```

Check station values, layout names, drive settings and API limits before starting reception. Restore LAN publishing only after checking the host IP.

## Adding XTR1 to an existing volume

Back up first. Stop the station. Replace the sample bridge IP, then run the following from the current project directory in a POSIX shell. It preserves other station fields.

```sh
docker compose stop
docker compose run --rm --no-deps -T inmartracker node --input-type=module -e 'import {readConfig,saveConfig} from "./station.mjs"; saveConfig({...readConfig(),rx:"192.0.2.2"})'
docker compose start
```

## Native storage

Stop the server. Copy the following files if present from the project root or the directory specified by `INMAR_DATA_DIR`. Restore into an empty data directory with private file permissions.

- `station.json`, `receiver-settings.json`, `inmarsat-cache.json`, `channel-observations.json`
- `tracker-registry.json`, `saved-layouts.json`
- `terminal-registry.sqlite` (private terminal history and vessel mappings, copy only with the server stopped)
- `flight-cache.jsonl`, `flight-provider.json`, `flight-admin.txt`

Keep `lan-ip.txt` in the project root and check its address before reuse. To migrate a native setup into Docker, see [first import](Docker-Installation.md#before-the-first-start).

## Update

Back up, fetch the desired release into the same project, and run `docker compose up -d --build --wait` or repeat the [native build](Native-Installation.md). Refresh each browser and verify the version in the header. If a rollback is necessary, keep a separate copy of the original backup and restore it with the matching source version.
