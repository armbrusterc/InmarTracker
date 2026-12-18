# SDR configuration

If reception is active, choose **Release RX** before changing receivers. Choose **RX source** in the receiver controls. The selector lists installed driver factories, even when hardware is unplugged. Only **Start RX** opens the device. Gain is in dB. Automatic gain control depends on the driver. RF bandwidth of zero leaves the filter at the driver default.

| Input | Initial sample rate | Connection |
| --- | ---: | --- |
| SMArTee XTR | 2.4 MS/s fixed | SkyDome XTR1 bridge on TCP 1234, configured by rx |
| RTL_TCP | 2.4 MS/s | Native network client with hostname or IPv4 address and optional port |
| ADALM-Pluto | 5 MS/s | SoapyPlutoSDR with libiio. Leave URI blank for discovery or use ip:192.168.2.1 or a libiio USB URI |
| HackRF | 8 MS/s | SoapyHackRF and libhackrf, optional serial |
| RTL-SDR | 2.4 MS/s | SoapyRTLSDR and librtlsdr, optional serial |
| Other local SDR | 2.4 MS/s starting value | Install the matching SoapySDR module and choose a supported rate |

For native USB builds, install SoapySDR development files before configuring CMake. Use -DCMAKE_PREFIX_PATH=/path/to/prefix if necessary. SoapySDR and all modules must share the same ABI. Restart the server after adding modules. Set SOAPY_SDR_PLUGIN_PATH for nonstandard module locations. Modules under build/sdr/lib/SoapySDR/modules* are also loaded. Both network inputs work without SoapySDR.

For a standard [rtl_tcp server](https://github.com/osmocom/rtl-sdr/blob/master/src/rtl_tcp.c), choose **RTL_TCP · network** and enter e.g. `radio.local:1234`. Port 1234 is the default. Use a trusted network. Select 1–3.2 MS/s, integer PPM correction and either tuner AGC or manual gain. Server hardware determines the actual rate and gain. RTL_TCP provides no settings readback. A missing or stalled stream times out after five seconds and retries automatically. A wrong protocol header stops acquisition. Use the XTR option for the SkyDome bridge.

Run `npm run test:network` after building the spectrum worker to check both network recovery and band return against simulated loopback sources.

Pluto and HackRF presets center on 1544.500 MHz. The 5 MS/s Pluto preset requests 5 MHz RF bandwidth. The input accepts 1 to 61.44 MS/s subject to the selected device, drivers and host. A mismatched rate readback stops acquisition. Stream errors trigger retries. Neither continuous high-rate USB capture nor extended Pluto RF bandwidth is implied by this range. The application does not modify the radio firmware. The Soapy worker uses receive channel zero and never opens a transmit stream.

Test the native transport without radio hardware by configuring with -DINMAR_TEST_SDR=ON, rebuilding and running `node tests/receiver.mjs`. This loads a test driver from an isolated directory. It checks finite synthetic tone blocks, not sustained throughput.

## Which port belongs where?

- **8787** is the browser dashboard on the station computer.
- **1234** is the default receiver service port on the radio host. Use the protocol matching that service. The XTR bridge needs [the rx setting](Docker-Installation.md#before-the-first-start). A directly attached SMArTee supported by SoapyRTLSDR uses **RTL-SDR · USB**.
- On Docker Desktop a service running on the host can be reached at `host.docker.internal:1234` if it listens on an accessible interface. A receiver hostname must resolve from inside the container.

For a basic RTL_TCP source, install your system's RTL-SDR utilities on the radio host. Start `rtl_tcp -a 192.168.1.20 -p 1234` with the radio host's own private address. Restrict access to your trusted station. Enter that address and port in the dashboard. The radio must be available exclusively to the server.

Changing receivers can change the preset center. Recheck the active profile and **Center MHz** before starting. [First reception](First-Reception.md) · [Recovery](Troubleshooting.md#receiver-recovery)

## Receiver settings across restarts

**Start RX** saves the applied settings. **Save RX** stores an idle preset without connecting. Each source remembers its most recent settings, shared by all viewers. The station also stores the selected profile, current frequency and return frequency in `receiver-settings.json` in the station data directory. Keep the Docker volume when replacing the container. A new station starts idle. An active station reconnects on startup, including when the receiver host is still booting. Choose **Release RX** to keep it idle. Startup sends no pointing commands.

## Start RTL_TCP at boot on Linux

On a systemd receiver, run [the installer](../tools/install-rtl-tcp.sh) as the normal user who can open the dongle. It requests sudo to install the service. Replace the example address with the receiver's own IPv4 address.

```sh
bash tools/install-rtl-tcp.sh 192.168.1.50
```

For a receiver whose address changes, use `bash tools/install-rtl-tcp.sh 0.0.0.0` to listen on all IPv4 interfaces. RTL_TCP has no authentication, so restrict access to trusted clients. In the dashboard, enter the receiver’s resolvable hostname or current LAN address. If the managed service is already running, apply a new bind address with `sudo systemctl restart inmartracker-rtl-tcp`.

The service uses TCP port 1234, 2.4 MS/s and 1545.5 MHz until the client applies its settings. An existing listener stays up until reboot. To take over sooner, stop the manual process and run `sudo systemctl start inmartracker-rtl-tcp`. Check with `systemctl status inmartracker-rtl-tcp` or `journalctl -u inmartracker-rtl-tcp -n 30`. Use **RTL_TCP** and **Start RX** in the web app. The host keeps the dongle open even after **Release RX**. To free it for another program and disable boot startup, run `sudo systemctl disable --now inmartracker-rtl-tcp`. Keep unauthenticated RTL_TCP on a trusted LAN.
