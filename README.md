# InmarTracker

**v0.28.0-beta.4** · Source beta for testing on a trusted network. The dashboard has no login and can control connected equipment. Keep it off the public internet.

InmarTracker is a receive-only L-band monitoring console for Classic Inmarsat AERO and Inmarsat-C (STD-C). A station computer runs the radio and decoders. A browser shows the spectrum, waterfall, channel assignments, decoded messages, aircraft history, STD-C network traffic and SafetyNET broadcasts. Multiple viewers can share the same receiver, trackers and saved layouts.

**[Install on Windows, macOS or Linux](docs/Install.md)** · [First start](docs/Quick-Start.md) · [Decoder options](docs/Quick-Start.md#choose-a-decoder) · [Receiver choices](docs/Hardware-Requirements.md) · [Troubleshooting](docs/Troubleshooting.md) · [Release history](CHANGELOG.md)

![Simulated InmarTracker console with numbered satellite, receiver, spectrum, channel, packet and aircraft controls](docs/images/dashboard.png)

*Simulated data. The [first reception walkthrough](docs/First-Reception.md) explains markers 1–6.*

## Choose an installation

| Your setup | Recommended path |
| --- | --- |
| Network RTL_TCP, network Pluto, or SkyDome XTR1 bridge | [Docker Compose](docs/Docker-Installation.md) includes the AERO, FANS and STD-C decoders. XTR1 requires a configuration step before first startup. |
| Direct USB receiver on macOS or Windows | [Native build](docs/Native-Installation.md) with SoapySDR and the matching driver, or put the radio on an RTL_TCP server. |
| Direct USB on Ubuntu or Debian | [Native build](docs/Native-Installation.md) or [Linux device mapping](docs/Docker-Installation.md#linux-usb). |
| No radio yet | Run the [quick start](docs/Quick-Start.md) through the dashboard check. No account, rotator or API credential is required. |

**Use a trusted network.** Docker defaults to localhost. See [LAN access](docs/Docker-Installation.md#lan-and-receiver-connectivity) to publish on one private address or all IPv4 interfaces. LAN viewers can see station details, control a shared receiver and operate an enabled drive. Keep the dashboard and receiver services off the public internet. Check local reception and data sharing rules before use.

## Operator guides

1. [Connect an SDR](docs/SDR-Configuration.md) and [set your station and pointing](docs/Station-and-Rotator.md).
2. [Verify first reception](docs/First-Reception.md) and learn the [workspace and channel labels](docs/User-Guide.md).
3. [Configure aircraft enrichment and spending limits](docs/Aircraft-Enrichment.md), if desired.
4. [Back up, restore and update](docs/Backup-and-Restore.md). See the [technical reference](docs/Signal-Reference.md) for DSP details, profile sources and decoder limits.

**Status** · Experimental. Docker and native builds have different feature sets. See [release readiness](docs/Release-Readiness.md) for validation scope and outstanding distribution checks.

## License

InmarTracker is free software under the [GNU General Public License version 3 only](LICENSE), provided without warranty to the extent permitted by law. See [project notices](NOTICE), [third-party terms](THIRD_PARTY.md) and [distribution instructions](docs/Licensing.md). The dashboard's **GPLv3 · Source** link includes a matching client source download.
