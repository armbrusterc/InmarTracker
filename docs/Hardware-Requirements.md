# Hardware and signal path

For live monitoring, start with an antenna and feed suited to the satellite's L-band downlink, an SDR that can tune the chosen frequencies around 1.5 GHz, a station computer and a modern browser. A dish with a suitable feed or a directional L-band antenna can be aimed manually. A drive is optional. A receiver's tuning range and its instantaneous bandwidth are different specifications.

```text
L-band antenna / feed
         │ coax
         ▼
Optional filter and low-noise amplifier
         │
         ▼
SDR ── USB ──► native station with SoapySDR
 or
SDR ── receiver host / network SDR ──► Docker or native station
                                               │
                                         HTTP + WebSocket
                                               │
                                      browser / trusted LAN
```

The optional Discovery Drive uses a separate network connection to the station. It handles pointing only. Audio, FFT and decoder data come from the SDR.

- Choose a clear view of the satellite. Check the feed polarization, coax losses and any powered antenna requirements against your equipment documentation. InmarTracker has no bias tee control. Arrange compatible power separately if required.
- Start with a modest sample rate. RTL_TCP transports two bytes per complex sample. At 2.4 MS/s that is 4.8 MB/s or 38.4 Mb/s before network overhead. A wired receiver connection helps isolate network problems.
- USB bandwidth, CPU load and the number of decoders can limit usable span. There is no verified minimum CPU or RAM specification. Establish a stable narrow capture before widening it.
- The station needs internet access to download build dependencies and refresh orbital elements. Aircraft lookups are optional. The browser connects to the station, so it needs no SDR drivers.

[Choose your SDR settings](SDR-Configuration.md) · [Quick start](Quick-Start.md)
