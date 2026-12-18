# Install InmarTracker

**Start with Docker** for an RTL_TCP or network Pluto receiver. Docker includes AERO, FANS, STD-C and the SDR drivers. You can explore the dashboard before connecting a radio. Native builds run directly on your computer and are useful for local USB receivers on Windows or macOS.

| Computer | Recommended | Without Docker |
| --- | --- | --- |
| Windows | [Docker in PowerShell](#windows-docker) | [Native in PowerShell](#windows-native) |
| macOS | [Docker in Terminal](#macos-docker) | [Native in Terminal](#macos-native) |
| Ubuntu or Debian | [Docker in Terminal](#linux-docker) | [Native in Terminal](#linux-native) |

**Fresh installs only.** Pick one option. Each block creates an InmarTracker folder in your home directory. Existing users should [update Docker](#update-docker) or [back up their station](Backup-and-Restore.md). XTR1 users and anyone moving a native station into Docker should [import before first startup](Docker-Installation.md#before-the-first-start).

The commands download the latest default branch. For private Gitea installations, copy the HTTP or HTTPS URL from **Clone** on the project page. Replace only `https://github.com/armbrusterc/InmarTracker.git` in your chosen block. Use Git's sign-in prompt for credentials.

## Docker settings

Paste your operating system's block unchanged for local access. For a shared station with voice, change **two lines** before pasting.

| Setting | Local defaults | Shared station with voice |
| --- | --- | --- |
| Dashboard | `INMAR_BIND_IP=127.0.0.1` | `INMAR_BIND_IP=0.0.0.0` |
| Voice | `ENABLE_VOICE=false` | `ENABLE_VOICE=true` |

The options are independent. Docker saves these settings in `.env` across updates. Follow applicable laws when using voice. **Only share on a trusted network.** The dashboard has no login and allows receiver and drive control. Wildcard binding publishes on every IPv4 interface. See [LAN options](Docker-Installation.md#lan-and-receiver-connectivity) for single-address access.

## Windows Docker

Install [Git for Windows](https://git-scm.com/downloads/win) and [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/). Start Docker Desktop with Linux containers and wait for the engine to start. Open **PowerShell** and paste the entire block together.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location $HOME
    if (Test-Path ./InmarTracker) { throw 'Folder exists. Use the update guide.' }
    docker info | Out-Null
    if ($LASTEXITCODE) { throw 'Start Docker Desktop first.' }
    docker compose version
    if ($LASTEXITCODE) { throw 'Docker Compose is required.' }
    git clone https://github.com/armbrusterc/InmarTracker.git InmarTracker
    if ($LASTEXITCODE) { throw 'Download failed. Check Git and the repository address.' }
    Set-Location ./InmarTracker
    @(
        'INMAR_BIND_IP=127.0.0.1'
        'ENABLE_VOICE=false'
        'INMAR_CONTAINER_NAME=inmartracker'
    ) | Set-Content -Path .env -Encoding ascii
    docker compose up -d --build --wait
    if ($LASTEXITCODE) { throw 'Check Docker messages above.' }
    docker compose ps
    Start-Process 'http://127.0.0.1:8787'
}
```

Look for **healthy** next to **inmartracker**. [Open your dashboard](#first-launch).

## macOS Docker

Install and start [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/). Open **Terminal**. Run `git --version` and finish installing Apple's command-line tools if prompted. Then paste this block.

```sh
(
  set -e
  cd "$HOME"
  if [ -e InmarTracker ]; then echo "Folder exists. Use the update guide."; exit 1; fi
  docker info >/dev/null
  docker compose version
  git clone https://github.com/armbrusterc/InmarTracker.git InmarTracker
  cd InmarTracker
  cat > .env <<'EOF'
INMAR_BIND_IP=127.0.0.1
ENABLE_VOICE=false
INMAR_CONTAINER_NAME=inmartracker
EOF
  docker compose up -d --build --wait
  docker compose ps
)
```

Look for **healthy** next to **inmartracker**. [Open your dashboard](#first-launch).

## Linux Docker

Install Docker Engine and the Compose plugin using the [Ubuntu](https://docs.docker.com/engine/install/ubuntu/) or [Debian](https://docs.docker.com/engine/install/debian/) instructions. Open **Terminal** and install Git with `sudo apt update && sudo apt install -y git`. If Docker requires administrator access, prefix each `docker` command with `sudo`.

```sh
(
  set -e
  cd "$HOME"
  if [ -e InmarTracker ]; then echo "Folder exists. Use the update guide."; exit 1; fi
  docker info >/dev/null
  docker compose version
  git clone https://github.com/armbrusterc/InmarTracker.git InmarTracker
  cd InmarTracker
  cat > .env <<'EOF'
INMAR_BIND_IP=127.0.0.1
ENABLE_VOICE=false
INMAR_CONTAINER_NAME=inmartracker
EOF
  docker compose up -d --build --wait
  docker compose ps
)
```

Look for **healthy** next to **inmartracker**. [Open your dashboard](#first-launch).

## First launch

1. Open [InmarTracker](http://127.0.0.1:8787) on the station computer. **Idle** means the dashboard is running and waiting for a receiver.
2. In **Broadband**, select **Station setup**. Follow [the illustrated setup](Quick-Start.md#configure-your-station) to enter your location and choose a satellite.
3. For RTL_TCP enter the **radio host's** address or resolvable hostname and port 1234. Select **Start RX** and look for **Receiving** and a moving waterfall.
4. For shared Docker access, open the **Docker computer's** private address on your other device, for example `http://192.168.1.50:8787`. Never browse to `0.0.0.0`. Find the address with `ipconfig` on Windows, **System Settings → Network** on Mac or `hostname -I` on Linux.

If the dashboard opens locally but another device on the same trusted subnet cannot reach it, check `docker compose ps` from the project folder. Look for `0.0.0.0:8787`. On Windows, if the firewall still blocks access, run this once in **PowerShell as Administrator** on a trusted Private network. This [firewall rule](https://learn.microsoft.com/en-us/powershell/module/netsecurity/new-netfirewallrule) permits local subnet access on the Private profile. It does not restrict existing rules.

```powershell
New-NetFirewallRule -DisplayName "InmarTracker" -Direction Inbound -Protocol TCP -LocalPort 8787 -Action Allow -Profile Private -RemoteAddress LocalSubnet
```

View Docker logs with `docker logs --tail 50 -f inmartracker`. Press Ctrl+C to leave the log viewer. The container keeps running. See [troubleshooting](Troubleshooting.md) if startup fails.

## Update Docker

[Back up the station](Backup-and-Restore.md) first. Rebuilding briefly interrupts reception and can clear in-memory messages. Keep the same directory and Docker volume. Git uses the original repository and branch.

**Windows PowerShell**

```powershell
& {
    Set-Location "$HOME/InmarTracker" -ErrorAction Stop
    git pull --ff-only
    if ($LASTEXITCODE) { throw 'Update stopped. Check Git output.' }
    docker compose up -d --build --wait
    if ($LASTEXITCODE) { throw 'Check Docker messages above.' }
    docker compose ps
}
```

**macOS and Linux Terminal**

```sh
cd "$HOME/InmarTracker" &&
git pull --ff-only &&
docker compose up -d --build --wait &&
docker compose ps
```

## Native installation

The basic build includes the waterfall, signal analyzer, RTL_TCP input and STD-C decoder. **For aircraft traffic**, stop the server and add the [AERO decoder](Native-Installation.md#optional-decoder-build). FANS and local USB radios require [additional libraries](Native-Installation.md#build-and-verify). Native Windows and Linux hardware support is experimental.

## Windows native

Install [Git](https://git-scm.com/downloads/win), [Node.js LTS](https://nodejs.org/en/download) (22.13 or newer), [CMake](https://cmake.org/download/) with PATH enabled and [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with **Desktop development with C++** and a Windows SDK. Open **Developer PowerShell** for Visual Studio. Use a recent CMake version that supports your installed Visual Studio.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location $HOME
    if (Test-Path ./InmarTracker) { throw 'Folder exists. Use the update guide.' }
    node -e "require('node:sqlite')"
    if ($LASTEXITCODE) { throw 'Install Node.js LTS with SQLite support.' }
    git clone https://github.com/armbrusterc/InmarTracker.git InmarTracker
    if ($LASTEXITCODE) { throw 'Download failed. Check Git and the repository address.' }
    Set-Location ./InmarTracker
    npm.cmd ci
    if ($LASTEXITCODE) { throw 'Dependency installation failed.' }
    cmake -S . -B build -A x64
    if ($LASTEXITCODE) { throw 'Check Visual Studio and CMake.' }
    cmake --build build --config Release
    if ($LASTEXITCODE) { throw 'Build failed.' }
    node server.mjs
}
```

Leave the terminal open. To stop, select **Release RX** and press Ctrl+C. [Open your dashboard](#first-launch).

## macOS native

In **Terminal**, run `xcode-select --install` and finish the installer if prompted. With [Homebrew](https://brew.sh/) installed, run `brew install node cmake pkg-config`. Then paste this block.

```sh
(
  set -e
  cd "$HOME"
  if [ -e InmarTracker ]; then echo "Folder exists. Use the update guide."; exit 1; fi
  node -e "require('node:sqlite')"
  git clone https://github.com/armbrusterc/InmarTracker.git InmarTracker
  cd InmarTracker
  npm ci
  cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
  cmake --build build --config Release
  node server.mjs
)
```

Leave the terminal open. To stop, select **Release RX** and press Ctrl+C. [Open your dashboard](#first-launch).

## Linux native

In **Terminal** on Ubuntu or Debian, install the compiler and build tools first.

```sh
sudo apt update && sudo apt install -y build-essential cmake git pkg-config
```

Install [Node.js LTS with npm](https://nodejs.org/en/download) (22.13 or newer). Verify `cmake --version` reports at least 3.19. Use a C++20 compiler.

```sh
(
  set -e
  cd "$HOME"
  if [ -e InmarTracker ]; then echo "Folder exists. Use the update guide."; exit 1; fi
  node -e "require('node:sqlite')"
  git clone https://github.com/armbrusterc/InmarTracker.git InmarTracker
  cd InmarTracker
  npm ci
  cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
  cmake --build build --config Release
  node server.mjs
)
```

Leave the terminal open. To stop, select **Release RX** and press Ctrl+C. [Open your dashboard](#first-launch).

## Restart a native installation

Open a new PowerShell or Terminal window in your home directory.

```
cd InmarTracker
node server.mjs
```

For LAN access, USB drivers and decoder builds see [native setup](Native-Installation.md).
