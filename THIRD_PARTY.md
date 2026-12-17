# InmarTracker third-party notices

This inventory covers the source tree and the build inputs for v0.28.0. Keep [NOTICE](NOTICE), [LICENSE](LICENSE), this file and [the license texts](licenses/) together. Third-party names identify the software and data used. They do not imply endorsement.

## JavaScript

Versions come from [package-lock.json](package-lock.json). The app bundles React, React DOM and Scheduler for browser clients. The server uses ws and satellite.js. esbuild builds the dashboard and its platform package is selected by npm.

| Package | Version | Terms and attribution |
| --- | --- | --- |
| [React](https://github.com/facebook/react), react-dom and scheduler | 19.3.1, 19.3.1 and 0.28.0 | [MIT, Meta Platforms and affiliates](licenses/React.txt) |
| [ws](https://github.com/websockets/ws) | 8.23.2 | [MIT, Einar Otto Stangvik, Arnout Kazemier, Luigi Pinca and contributors](licenses/ws.txt) |
| [satellite.js](https://github.com/shashwatak/satellite-js) | 6.0.2 | [MIT, Shashwat Kandadai, UCSC Jack Baskin School of Engineering](licenses/satellite.js.txt) |
| [esbuild](https://github.com/evanw/esbuild) and @esbuild platform packages | 0.28.2 | [MIT, Evan Wallace](licenses/esbuild.txt). Native installations use the locally installed tool. The Docker runtime uses the prebuilt client. |

## Satellite profiles and DSP

The [InmarScope revision used by this release](https://github.com/SarahRoseLives/InmarScope/tree/ea3602e92ba35a061140456013d60d436a40bd33) identifies its project license as [GNU GPL v3](LICENSE). Its contributors supply the DDC header, AMBE wrapper and build definitions used here. The tracking and decoder code also follows its interpretation of Classic AERO system tables. See [the modification notice](NOTICE).

- The 3-F5, 4-F3, Alphasat and 6-F1 input files identify **GPL-3.0-or-later** and credit [inmarsat-sniffer](https://github.com/alphafox02/inmarsat-sniffer/blob/c5e767ec75b1511fdc44a0644f600d228144467d/satellites.c). The original license choice for those inputs remains available.
- The historical 4-F1 and successor 4-F2 input files credit the February 2024 [David L. Wilson and Sergi.vdl2 frequency survey published by thebaldgeek](https://github.com/thebaldgeek/thebaldgeek.github.io/blob/828314e0512604879df6828ee5cbda2d02f9ea6d/L-Band.md). The 4-F2 metadata references [KrakenRF](https://github.com/krakenrf/discoverydish_docs/wiki/09.-Inmarsat-STD%E2%80%90C,-AERO-and-Pirates-Setup). These two files carry no individual license field. The importer extracts frequency facts and references. No separate license for the external survey text is asserted.
- See [the signal reference](docs/Signal-Reference.md) for analysis reference data from NovAtel, Hemisphere, Fugro and SeaSTAR.

| Native component | Terms and notices |
| --- | --- |
| JAERO DSP as adapted in InmarScope | [MIT, Jonathan (Jonti) Olds](licenses/JAERO.txt) |
| libcorrect within JAERO | [BSD-3-Clause, Brian Armstrong](licenses/libcorrect.txt) |
| [libaeroambe](https://github.com/jontio/libaeroambe/blob/master/libaeroambe/LICENSE) material in InmarScope's voice wrapper | [MIT, libaeroambe team](licenses/libaeroambe.txt) |
| mbelib | [ISC, mbelib Author](licenses/mbelib.txt). Read the [upstream patent notice](licenses/voice-patent-notice.txt) before building, using or distributing voice support. |
| libacars | [MIT, Tomasz Lemiech](licenses/libacars.txt). Includes Rocksoft CRC material by Ross Williams and asn1c by Lev Walkin and contributors under [the included notices and BSD terms](licenses/libacars-included.txt). |
| [SoapyPlutoSDR](https://github.com/pothosware/SoapyPlutoSDR/tree/0496575e64807ef5b41820bacd7bd3063ef2cd39) | [LGPL-2.1 and contributor notices](licenses/SoapyPlutoSDR.txt). The plugin is dynamically loaded. |

## Runtime and services

Docker uses the Node.js Debian bookworm slim base. The Node distribution includes its [license and bundled software notices](https://github.com/nodejs/node/blob/main/LICENSE) at /usr/local/LICENSE. Debian packages retain /usr/share/doc/&lt;package&gt;/copyright and /usr/share/common-licenses. These include SoapySDR, RTL-SDR and HackRF modules and device libraries, libiio, libad9361, libusb, Jansson, libxml2, zlib and their dependencies. Consult the exact package records in the built image. The [distribution guide](docs/Licensing.md) describes source delivery, inspection and replacement of shared libraries.

[CelesTrak](https://celestrak.org/), [adsbDB](https://www.adsbdb.com/), [ADSB.lol](https://www.adsb.lol/), [FlightAware](https://www.flightaware.com/commercial/aeroapi/) and [Flightradar24](https://fr24api.flightradar24.com/) supply external data under their respective terms. ADSB.lol data is provided under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). InmarTracker's software license does not grant rights to redistribute external data, received traffic, credentials or recordings.

## STD-C map

The simplified land outlines in `safetynet-land.mjs` use [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) v4.1 public-domain land data via the QGIS World Map.
