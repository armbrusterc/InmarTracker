# Native installation

**Fresh install** · [Windows PowerShell](Install.md#windows-native) · [macOS Terminal](Install.md#macos-native) · [Linux Terminal](Install.md#linux-native)

Use native mode for a local USB radio or to build individual workers. **The basic build provides the spectrum, signal analyzer and built-in STD-C worker.** RTL_TCP and XTR1 work without SoapySDR. The P-channel decoder, audio and FANS require additional libraries. For the shortest route from network radio to decoded messages use [Docker](Docker-Installation.md).

## Prepare the host

Install Node.js 22.13 or newer (the terminal registry uses built-in SQLite) with npm, CMake 3.19 or newer, Git and a C++20 toolchain. Check `node --version`, `npm --version` and `cmake --version`. Open a terminal in the directory containing package.json. Keep the build directory named `build` because the server uses that path.

### macOS

Install Apple's command-line tools with `xcode-select --install` if needed. If using Homebrew, install the remaining tools with `brew install node cmake pkg-config`. For USB add SoapySDR and the matching driver. Use a common architecture and package prefix. An Apple Silicon installation typically uses `/opt/homebrew`. If CMake cannot find SoapySDR, add `-DCMAKE_PREFIX_PATH="$(brew --prefix)"` to the configure command.

### Ubuntu and Debian

Install the build tools with `sudo apt install build-essential cmake git pkg-config`. Check the installed Node version separately. Older distribution packages may require a newer Node installation. For local USB use `sudo apt install libsoapysdr-dev soapysdr-tools` plus the appropriate receiver module, for example `soapysdr0.8-module-rtlsdr` where available. Check the driver with `SoapySDRUtil --info`. Use the device vendor's udev rules and group permissions.

### Windows

Install Node.js with npm, Git, CMake and Visual Studio 2022 Build Tools with **Desktop development with C++** and a Windows SDK. Use an x64 Developer PowerShell. Configure with `cmake -S . -B build -G "Visual Studio 17 2022" -A x64` in place of the configure command below. The server expects Release executables in `build/Release`. Add the directories containing any required SoapySDR runtime DLLs and vendor libraries to PATH. Native Windows hardware and optional decoder builds still need validation. Docker with a network source avoids those build dependencies.

## Build and verify

```sh
npm ci
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release
node test.mjs
npm run test:network
```

The network tests use simulated loopback sources and a disposable server. Optional decoder tests can be skipped when a worker is missing. Check the build output for each target you need.

| Target | Enables | Additional dependency |
| --- | --- | --- |
| spectrum, analyze | FFT, waterfall and peak analysis | None |
| stdc | STD-C network monitoring and SafetyNET | None |
| receiver | Local radios and network Pluto | SoapySDR development package and matching runtime module |
| aero | P-channel decoding and assignments | InmarScope headers and JAERO DSP |
| voice | Assigned-channel audio | aero dependencies and mbelib in the same library directory |
| fans | ADS-C and CPDLC interpretation | pkg-config and libacars-2 development files, plus decoded AERO messages |

## Optional decoder build

Stop the native server with Ctrl+C first. Pick one block below. Each uses the same InmarScope source revision as the [Dockerfile](../Dockerfile). Run from the project root after building the basic tools. A sibling directory keeps third-party source out of this checkout. Use a new directory if that path is occupied.

**macOS and Linux Terminal**

Open a new terminal and run `cd "$HOME/InmarTracker"` if you used the quick install.

```sh
git clone https://github.com/SarahRoseLives/InmarScope.git ../InmarScope
git -C ../InmarScope checkout --detach ea3602e92ba35a061140456013d60d436a40bd33
SCOPE="$(cd ../InmarScope && pwd)"
cmake -S tools/dsp -B build/dsp -DINMARSCOPE="$SCOPE" -DCMAKE_BUILD_TYPE=Release
cmake --build build/dsp --config Release
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DINMARSCOPE="$SCOPE" -DJAERO_LIBRARY="$PWD/build/dsp/libjaero_dsp.a"
cmake --build build --config Release --target aero
node test.mjs
```

**Windows Developer PowerShell (experimental)**

Use the same Visual Studio installation as the basic build. If the DSP library fails to compile on your toolchain, use [Docker with a network receiver](Install.md#windows-docker) for AERO.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location "$HOME/InmarTracker"
    if (Test-Path ../InmarScope) { throw 'Choose an unused folder for InmarScope.' }
    git clone https://github.com/SarahRoseLives/InmarScope.git ../InmarScope
    if ($LASTEXITCODE) { throw 'Download failed.' }
    git -C ../InmarScope checkout --detach ea3602e92ba35a061140456013d60d436a40bd33
    if ($LASTEXITCODE) { throw 'Could not select the required revision.' }
    $scopePath = (Resolve-Path ../InmarScope).Path
    cmake -S tools/dsp -B build/dsp -A x64 "-DINMARSCOPE=$scopePath"
    if ($LASTEXITCODE) { throw 'DSP configuration failed.' }
    cmake --build build/dsp --config Release
    if ($LASTEXITCODE) { throw 'DSP build failed.' }
    $library = (Resolve-Path build/dsp/Release/jaero_dsp.lib).Path
    cmake -S . -B build -A x64 "-DINMARSCOPE=$scopePath" "-DJAERO_LIBRARY=$library"
    if ($LASTEXITCODE) { throw 'AERO configuration failed.' }
    cmake --build build --config Release --target aero
    if ($LASTEXITCODE) { throw 'AERO build failed.' }
    node test.mjs
}
```

Optional voice support is off by default. To enable it, add `-DENABLE_VOICE=ON` to both CMake configure commands above and change `--target aero` to `--target aero voice`. To disable it in an existing build, repeat the original steps with `-DENABLE_VOICE=OFF` on both configure commands. Restart the server after rebuilding. Follow all applicable laws if you use this feature.

For FANS, install [libacars 2](https://github.com/szpajder/libacars) with development headers. Verify `pkg-config --modversion libacars-2`, rerun the main CMake configure command and build `cmake --build build --config Release --target fans`. If the package is outside the default search path, set PKG_CONFIG_PATH to its pkgconfig directory. Use matching compiler architectures throughout.

## Start the station

Run `node server.mjs` in the project root and open <http://127.0.0.1:8787>. Follow [station setup](Station-and-Rotator.md) and [receiver setup](SDR-Configuration.md). Stop the server with Ctrl+C after releasing the receiver.

For optional LAN access, put the station computer's private IPv4 address alone in `lan-ip.txt` in the project root and restart. Browse to `http://<address>:8787` on the tablet. Anyone reaching that port can read station details and operate the receiver and enabled drive. Use only a trusted LAN. Remove the file and restart to return to localhost only. Docker uses [different LAN settings](Docker-Installation.md#lan-and-receiver-connectivity).
