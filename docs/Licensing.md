# Licensing and distribution

InmarTracker's original code and documentation use **GPL-3.0-only**. The [license](../LICENSE) and [project notice](../NOTICE) apply throughout the repository except where material carries its own terms. The [third-party inventory](../THIRD_PARTY.md) maps the native and browser dependencies to their notices. The project has selected version 3 only. This does not narrow any broader rights granted for an individual upstream input.

## Running a private station

Keep setup files and credentials private. Users opening the web app can select **GPLv3 · Source** for the full license, notice, third-party terms and dashboard source. The server generates the client download from the actual esbuild inputs with the locked dependency list. It contains no station data directory. The station API, SDR stream, aircraft histories and provider credentials are separate from the client source.

To verify the download, save `/ui-source.json` from your own build. Inspect the files object and restore its UTF-8 contents under the listed relative paths in an empty directory. Run `npm ci` and `node browser-assets.mjs`. Compare `build/ui.js` with the server's `/ui.js`. The React, React DOM and Scheduler MIT notice is embedded in the bundle. Preserve it when building other clients.

## Source release checklist

1. Start from a clean, reviewed revision. Check authorship, rights to contributions, repository history, the release tag, private information and the exact upstream licenses. Share the source tree, build scripts, dependency lockfile, notices, license texts and modification history together. Preserve the original credit and license fields when regenerating survey profiles.
2. Run `npm ci`, the [native build](Native-Installation.md#build-and-verify), `npm test` and `npm run test:network`. The license check compares locked package versions and terms, installed notices and source pins. For the native inputs, run `node tools/check-licenses.mjs /path/to/InmarScope /path/to/SoapyPlutoSDR` using the Dockerfile revisions. Docker performs that check during its build.
3. Review changes to any dependency, attribution, URL, generated data or license before updating the checks. Preserve notices and prominently identify modifications and their dates. Keep the legal link available in interactive versions. Refer to [GPLv3 sections 4–6](https://www.gnu.org/licenses/gpl-3.0.html#section4).
4. Review the [voice codec notice](../licenses/voice-patent-notice.txt) before compiling or distributing voice support. The upstream MIT and ISC permissions alone cannot establish patent clearance for a particular jurisdiction. Review the use of third-party survey material and provider terms. Do not bundle station data, messages, tokens or private logs.

## Additional steps before distributing an image or executable

Publishing source and a Dockerfile is a different release from providing a prebuilt image. For every published architecture and image digest, retain the **exact** matching sources, notices and build inputs. A moving branch or package download link can change. An image label or package inventory alone is insufficient.

The Docker image contains the application build tree at `/usr/src/inmartracker`, selected InmarScope inputs at `/usr/src/InmarScope` and the Pluto plugin source at `/usr/src/SoapyPlutoSDR`. The native sources are unmodified inputs selected for this build. The Dockerfile records compiler commands. Debian copyright files remain under `/usr/share/doc`, shared license texts under `/usr/share/common-licenses`, and Node notices under `/usr/local/LICENSE`. The package inventory in `/usr/src/debian-packages.tsv` records binary name, binary version, architecture, source package and source version.

Run the following from the source directory with a **new** destination outside the release tree. It downloads hundreds of MB of matching Debian source packages. No running station container, host station directory or credentials are used.

```sh
docker build -t inmartracker:0.28.0 .
sh tools/export-licenses.sh inmartracker:0.28.0 ../inmartracker-0.28.0-sources
```

The tool collects the application tree, selected native source, bundled server packages, matching Node.js source verified against the published SHA-256 digest, Node notices, package manager files, Debian copyright files and exact Debian source packages from signed APT indexes. Keep the image ID, architecture, registry manifest digest, runtime versions and checksums together. If a package has left the index, use [Debian Snapshot](https://snapshot.debian.org/) to recover the exact source and verify its checksums. Stop the binary release if any required source is missing.

Review the archive for completeness before publishing. Check each bundled component's own terms and supply any additional required source or notices, including for the runtime and base image. Confirm the [Node source](https://nodejs.org/dist/) matches the recorded version. Preserve the ability to replace shared libraries and plugins. A recipient can rebuild the Pluto plugin using its provided source and the Dockerfile's CMake commands, then replace `/app/plugins/libPlutoSDRSupport.so` with an ABI-compatible build. Keep interfaces, build scripts and any required installation information available. Do not impose terms that prohibit permitted modification or reverse engineering for debugging those changes.

For network distribution, provide equivalent access to corresponding source at no extra charge alongside each binary or image with clear instructions. Keep the archives accessible for the required period. See [GPLv3 section 6](https://www.gnu.org/licenses/gpl-3.0.html#section6) and the [Pluto LGPL terms](../licenses/SoapyPlutoSDR.txt). The export is a collection tool. It cannot decide ownership, patent status, provider rights or whether a particular distribution is compliant.
