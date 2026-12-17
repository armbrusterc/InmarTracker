# From a waterfall to the first message

![Example dashboard with six numbered controls and simulated test messages](images/dashboard.png)

The illustration uses the earlier combined layout. Use **Broadband** for steps 1–3 and **Aero** for steps 4–6. The frequencies, traces and messages illustrate the controls. Your station may see different signals or none. Open **Panels** to enable any missing panes.

1. **Satellite and plan.** Check the selected satellite, true azimuth and elevation against where the antenna points. **RX plan** identifies the active profile. Open **Plan** to see its candidate frequencies. For example, the 4-F3 profile at 1545.500 MHz and 2.4 MS/s includes the 1545.110 MHz reference. Use the profile for your site.
2. **Receiver.** Select the source and check its connection, gain and center. Select **Start RX**. The button becomes **Release RX** and the status changes to **Receiving** once samples arrive.
3. **Waterfall.** Look for persistent vertical traces above Signal Tracks and Track Register. For a combined FFT and waterfall, select **Panels → Spectrum**. The newest waterfall line is at the top. Click a peak to add an M marker. A visible carrier alone cannot identify the service.
4. **P channels.** Watch the **Valid** count increase. Three CRC-valid units confirm a channel. **Live** means recent valid signaling. A preset can remain a candidate if it is inactive or outside your beam.
5. **Packet log.** Select a live P row to filter by source. Choose **All** and keep **Hide empty** enabled for readable content. For a diagnostic check, disable it temporarily. Clear the source with **×**. ACARS messages can be intermittent even with valid signaling.
6. **Aircraft.** When an ACARS message with content and a usable identifier arrives, open the aircraft row to inspect its history. This works with all external lookups off.

If the waterfall scrolls but no P channel confirms, check [plan, decoder and signal issues](Troubleshooting.md). For a new signal, use [Test AERO](Signal-Reference.md#peak-tracking-and-identification). For a voice assignment outside the current band, see [returning to the original center](User-Guide.md#changing-bands).
