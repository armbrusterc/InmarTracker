# SDR configuration

If reception is active, choose **Release RX** before changing receivers. Choose **RX source** in the receiver controls. The selector lists installed driver factories, even when hardware is unplugged. Only **Start RX** opens the device. Gain is in dB. Automatic gain control depends on the driver. RF bandwidth of zero leaves the filter at the driver default.

| Input | Initial sample rate | Connection |
| --- | ---: | --- |
| SMArTee XTR | 2.4 MS/s fixed | SkyDome XTR1 bridge on TCP 1234, configured by rx |
| RTL_TCP | 2.4 MS/s | Native network client with hostname or IPv4 address and optional port |
| ADALM-Pluto | 6 MS/s over IP, 5 MS/s for USB or discovery | SoapyPlutoSDR with libiio. Leave URI blank for discovery or use ip:192.168.2.1 or a libiio USB URI |
| HackRF | 8 MS/s | SoapyHackRF and libhackrf, optional serial |
| RTL-SDR | 2.4 MS/s | SoapyRTLSDR and librtlsdr, optional serial |
| Other local SDR | 2.4 MS/s starting value | Install the matching SoapySDR module and choose a supported rate |

For native USB builds, install SoapySDR development files before configuring CMake. Use -DCMAKE_PREFIX_PATH=/path/to/prefix if necessary. SoapySDR and all modules must share the same ABI. Restart the server after adding modules. Set SOAPY_SDR_PLUGIN_PATH for nonstandard module locations. Modules under build/sdr/lib/SoapySDR/modules* are also loaded. RTL_TCP and the XTR bridge work without SoapySDR. A network Pluto still requires SoapyPlutoSDR.

For a standard [rtl_tcp server](https://github.com/osmocom/rtl-sdr/blob/master/src/rtl_tcp.c), choose **RTL_TCP · network** and enter e.g. `radio.local:1234`. Port 1234 is the default. Use a trusted network. Select 1–3.2 MS/s, integer PPM correction and either tuner AGC or manual gain. Server hardware determines the actual rate and gain. RTL_TCP provides no settings readback. A missing or stalled stream times out after five seconds and retries automatically. A wrong protocol header stops acquisition. Use the XTR option for the SkyDome bridge.

Run `npm run test:network` after building the spectrum worker to check both network recovery and band return against simulated loopback sources.

Pluto and HackRF presets center on 1544.500 MHz. New Pluto presets request RF bandwidth equal to the initial sample rate. The input accepts 1 to 61.44 MS/s subject to the selected device, drivers and host. A mismatched rate readback stops acquisition. Buffered Pluto accepts up to 1 sample/s of hardware rounding. Stream errors trigger retries. Neither continuous high-rate USB capture nor extended Pluto RF bandwidth is implied by this range. The application does not modify the radio firmware. The Soapy worker uses receive channel zero and never opens a transmit stream.

Test the native transport without radio hardware by configuring with -DINMAR_TEST_SDR=ON, rebuilding and running `node tests/receiver.mjs`. This loads a test driver from an isolated directory. It checks synthetic tones, IQ ordering across partial reads, startup discard, timeout and queue saturation.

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

## Network Pluto over a wireless bridge

1. On **Broadband**, select **Release RX** if needed. Select **ADALM-Pluto** and enter a **Pluto URI** such as `ip:192.168.2.1`.
2. Start with **6 MS/s**, **6 MHz RF BW** and **1,048,576** under **RX buffer · samples**. Saved settings take precedence, so check the rate and bandwidth after upgrading.
3. Select **Save RX** to keep the receiver idle or **Start RX** to save and receive. Use **Release RX** before changing the buffer. Retuning, reconnecting or restarting RX opens a fresh stream and discards the first refill for settling.

The buffer holds complex IQ pairs. Choose 65,536, 131,072, 262,144, 524,288, 1,048,576 or 2,097,152 samples. The largest size is experimental. If allocation fails, close any other receiver clients and try a smaller size. USB and automatic discovery use the driver default unless you explicitly select a buffer.

At 6 MS/s, 524,288 samples take about 87 ms to fill and 1,048,576 take about 175 ms. A larger buffer tolerates more network jitter and adds latency. Try 524,288 for faster display and audio response on a stable link. The reference bridge sustained up to 7 MS/s in direct libiio tests. This is a test point, not an application limit. The link needs at least 192 Mbps of IQ payload at 6 MS/s or 224 Mbps at 7 MS/s, plus transport overhead.

### Diagnostics

- **Received** averages complete sample pairs over monotonic time since the first delivered refill. **Mbps IQ** assumes 16 bits each for I and Q on the Pluto link. It excludes protocol overhead. **Refill** includes driver conversion and transport. A fast average cannot rule out occasional gaps.
- **Queue** shows pending buffers out of four when a refill completed. A separate writer sends up to 65,536 pairs per block to the existing CF32 pipeline. If all four slots remain occupied, the new block is counted as lost and the receiver reconnects to avoid combining samples across a gap. Known loss counts cover this queue only. Hardware loss, transport interruptions and intentional settling discards are separate.
- **HW overflow** uses optional libiio 0.x register reads on an explicit IP URI. Install development headers and make libiio visible to pkg-config before configuring a native build. The check reads bit 2 of register `0x80000088` on `cf-ad9361-lpc` at startup and periodically while clear. It never clears another client's status. An already-set flag or an unavailable status means new overflow events cannot be determined.
- Timeouts, stalls and scheduled retries accumulate across automatic reconnects. Timing starts over with each new connection. The driver can report different transport errors as timeouts.

### Configuration and verification

The station saves `sources.plutosdr.rxBuffer` in `receiver-settings.json`. An older IP profile missing the field gets 1,048,576 without changing its saved tuning. The internal receiver helper accepts an optional final buffer argument after gain. It passes `bufflen` to SoapyPlutoSDR during RX stream setup and checks the resulting stream MTU. The bundled driver uses this value in `iio_device_create_buffer`. Update incompatible native plugins if the MTU check fails.

Test 6 and 7 MS/s with both 524,288 and 1,048,576 samples, keeping frequency and gain fixed. Run at least two minutes per combination and ten minutes for the 6 MS/s default. Watch for at least 99% of the requested rate, no retries or known drops and a clear hardware flag. Treat unavailable hardware status as inconclusive. Check valid decoder counts on a known signal. Retune away and back, release and start again, then restart the station and verify the saved settings. On an isolated test station, interrupt only its link to the receiver, restore connectivity and confirm the stream and decoder counters resume. InmarTracker has no built-in raw IQ recorder.

## Receiver health and automatic recovery

The header shows recent IQ delivery for every source, including RTL_TCP, XTR and USB. After about ten seconds of samples, the station compares delivered bytes with the requested rate using a rolling ten-second window. This measures input to the DSP pipeline. The Pluto diagnostics also show the average since connection, which changes more slowly.

| Header | Delivery | Action |
| --- | --- | --- |
| Healthy (green) | At least 98% | Normal operation |
| Reduced (amber) | 90% to below 98% | Check the network and CPU load |
| Low (red) | Below 90% | Reconnect after 20 continuous seconds below 90% |

Broadband shows the measured rate, recovery countdown, restart count and cooldown. The watchdog runs on the station even with no browser open. It keeps the same tuning and uses normal reconnect handling. After a watchdog restart, it waits at least two minutes before triggering another. Normal connection timeouts still apply. Manual RX starts and retunes reset the watchdog history.

Aero shows stale previously confirmed P channels after 12 seconds without valid units. Check **Decoder diagnostics** for the age of the last unit, correction in Hz and worker errors. STD-C reports lost synchronization after 22 seconds without a new frame following a lock. An empty band or lost decoder lock alone never restarts the receiver.

## Aero frequency correction

While receiving, expand **Frequency drift** in Broadband or Aero decoder diagnostics. The graph shows the measured offset in teal and the correction applied to the 600 and 1,200 bps P-channel decoders in yellow. The sortable UTC history holds up to 120 readings, about ten minutes under steady conditions. A fresh RX start or retune clears the history. Automatic reconnects preserve it.

**Auto** is the default. The station checks for agreement across at least three 600 bps reference carriers. When a stable offset changes by at least 120 Hz, the narrowband decoders resynchronize. Automatic adjustments are spaced at least 12 seconds apart. If references disappear, the measured value goes blank and Auto holds the last correction. The receiver and 10,500 bps decoders keep running.

To override Auto, enter **MSK ppm** between −20 and +20 and select **Apply manual**. Use a positive value for peaks above their nominal frequencies. For example, a peak 1,540 Hz below nominal at a center frequency of 1,545.5 MHz calls for about −0.996 ppm. The station saves the override and continues measuring drift. Select **Auto** to resume tracking. This setting is separate from RTL_TCP hardware PPM and does not retune the radio.
