# Pluto clock stability and GPS discipline

**Goal** — Keep narrowband Aero P channels locked as the unconditioned tower cabinet warms and cools. Target less than 15 Hz of reference-induced error at 1545.5 MHz while GPS locked (about 9.7 ppb). This is a design goal, unverified on hardware.

## What we observed

Offsets are received peak frequency minus nominal channel frequency. At 1545.5 MHz, 1 ppm equals 1,545.5 Hz.

| Production observation | Offset | Equivalent ppm |
|---|---:|---:|
| Earlier 600 bps reference peaks | −1,540 Hz | −0.996 |
| Later peaks, individually checked | +1,050 Hz | +0.679 |
| Difference between snapshots | 2,590 Hz | 1.676 |

A separate estimator check on the later feed accepted 57 of 57 readings over roughly 14 seconds. It initially selected +1,070 Hz and ended at +1,058 Hz. The old production decoder showed 0 Hz applied. The 10,500 bps channels tune independently.

**Uncertainty** — These snapshots lack paired temperatures and a continuous time record. They establish an apparent shift, without identifying its cause, rate or full daily range. Verify against a stable independent RF source before attributing it to the Pluto.

**Software bench test** — Injected −1,540 Hz, estimated −1,546 Hz. Manual +0.8 ppm applied +1,236 Hz. Returning to Auto restored −1,546 Hz on the same connection. This was simulated IQ. Production lock recovery remains unverified.

## Hardware options

- **Factory baseline** — [Analog Devices](https://developer.analog.com/docs/system-level/tools/pluto/users/name/) lists a 40 MHz Rakon RXO3225M with ±25 ppm combined initial, temperature, voltage and drift allowance. The complete Pluto was tested over 10–40 °C. An industrial clock alone cannot qualify the whole receiver for outdoor temperatures.
- **Quick experiment** — [QRP Labs ProgRock2](https://qrp-labs.com/progrock2.html), listed at $18, 18.4 × 17.1 mm. Accepts external 1 PPS and synthesizes 40 MHz. Check phase noise, spurs and one-second correction effects on decoder locks. The [manual](https://qrp-labs.com/images/progrock2/ProgRock2_1_00b.pdf) estimates 1.65 Vpp into 50 Ω and recommends ≥1 kΩ for best noise performance. Consider a low-jitter buffer.
- **Preferred DIY design** — Native 40 MHz voltage-controlled, temperature-compensated oscillator (VCTCXO). Aim for −40 to +85 °C, ±0.1 ppm temperature stability and roughly ±5 ppm tuning. Allow an SMD oscillator on a DIP adapter. Exact part, fit and phase noise remain open.
- **Alternatives** — Plain VCXO or discrete varactor oscillator needs more thermal characterization. A tunable OCXO offers strong thermal stability if power, warmup and enclosure space permit.

## Proposed HAT build

1. Share the [Adafruit GPS HAT PPS pad](https://learn.adafruit.com/adafruit-ultimate-gps-hat-for-raspberry-pi/pinouts) with Pi GPIO4. Buffer if necessary. PPS provides timing only. The Pluto needs a continuous 40 MHz reference.
2. Feed a buffered 40 MHz output to Pluto CLK_IN over short 50 Ω coax. Divide a feedback branch by four with a 74AC74. Use hardware capture on a DIP MCU to measure the 10 MHz feedback against PPS. Verify counter speed and pin allocation before choosing the MCU.
3. Adjust tuning voltage through a precision reference, SPI DAC and RC filter. Candidate MCP4921, 12-bit DIP-8. With a linear ±5 ppm pull range, one ideal step corresponds to 3.8 Hz at L-band. Consider 16 bits if more range is needed.
4. Acquire quickly, then average over 30–120 seconds. Hold the last stable voltage on GPS loss. Log oscillator temperature and DAC code before attempting temperature-based holdover. Use filtered power, short RF paths and a good ground return.
5. Verify the [Rev D input circuit](https://wiki.analog.com/_media/university/tools/pluto/hacking/plutosdr_schematic_revd.pdf#page=7) against the actual board. It shows 50 Ω termination, clock conditioning and +14.3 dBm maximum. Measure loaded waveform, overshoot and power before connecting. Square-wave and sine-wave power differ at equal Vpp.

## Next test

Log at least 24 hours per clock through comparable temperature swings. Keep tuning, gain, sample rate, antenna and correction mode fixed. Export measured and applied offsets separately with timestamps, cabinet and oscillator temperatures, valid units per minute, lock duration, resyncs and IQ drops. The app’s rolling history covers roughly ten minutes, so use a longer logger. Compare cold starts, rapid temperature changes and GPS holdover. Favor the clock that reduces drift while preserving decoder performance and spectral purity.
