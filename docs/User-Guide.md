# Operator guide

[Follow the numbered screen tour](First-Reception.md) for a first session. Changes to tuning, trackers, the drive and automatic enrichment affect the station. Packet filters, the active layout and selected aircraft are local to the viewer.

## Monitoring layout

Hover over a pane title, focus it with Tab or tap it for a quick definition. Press Escape or tap elsewhere to dismiss.

### Save a desktop layout for a tablet

1. Arrange the desktop panels. Open **Panels**, enter a name and choose **Save as new**.
2. Open the same station on the tablet and select the name from the header dropdown. Loading a layout replaces unsaved edits in that browser. Panels adapt to the available width.
3. To change a saved layout, select its name under **Panels** and confirm **Update**. **Rename** and **Delete** affect the copy shared by all viewers.

The station stores named layouts in `saved-layouts.json`. Older browser saves import once when that browser opens the updated app. Conflicting names receive a numbered suffix.

### Arrange and filter panes

Open **Panels** to show or hide any monitoring panel and the station and receiver controls. Leave at least one monitoring panel visible. **Monitor** pairs the combined spectrum with all trackers. **Split plots** opens independent FFT and waterfall panels with the tracker table and packets. **Trackers only** expands the table. Hiding controls does not stop the receiver, drive or audio. All plots use the same tuning and accept clicks to add shared trackers.

**Track register** shows the current satellite's remembered and active P, C, M and U channels. Select a type, limit the view to **In band**, or select Type, MHz or Status to sort. Select again to reverse the order. Packet headers and assignment stripes follow the source P color.

Drag a bottom edge to change just that panel’s height. Panels below move to make room. Drag side dividers to adjust widths within a row, or a bottom corner to change both dimensions. Resizing snaps in 16-pixel steps. Arrow keys work on focused handles. **Reset all panel sizes** keeps the arrangement.

Drag the dotted handle to a panel’s left or right side to insert beside it, to its top or bottom to create a row, or to its center to swap. You can also activate two handles to swap. Escape cancels selection. **Panels** offers row selectors and a **Waterfall + Packets on top** shortcut. Narrow screens wrap large rows. **Reset layout** restores the original grid.

Desktop screens show the spectrum beside the P channels, with independent scrolling for each list. Click a P marker or tracker row to filter **Packet log** by source. Click it again or use the × beside its ID to clear. C, U and M trackers have no packet decoder. Click the parent P number in C channels to see its traffic. Hover a P row for its latest UTC timestamp. An asterisk marks a table probe. Select **C only** to filter assignment history or **Hide empty** to show packets with content. **Analysis guide & test counts** expands the diagnostic details. Narrower screens use two columns or a single stack.

## Reading channel labels

| Label | Meaning |
| --- | --- |
| M1, M2 | Manual peaks placed by a viewer. |
| U1, U2 | Unclassified signals detected by the survey. Auto AERO can promote a confirmed U signal to a P channel. |
| P1, P2 | Ground-to-air Classic AERO channels in the current plan. Check **Live** and valid counts before trusting a preset. |
| C1, C2 | Assigned voice channels. The arrow and color point to the P channel that announced the assignment. |
| T | Data assignment counted in signaling history. |
| AES / GES | Aircraft earth station / ground earth station. An AES address alone is tentative for matching an aircraft to a public registry. |
| ACARS | Aircraft Communications Addressing and Reporting System. Message content appears in the packet log. |
| ADS-C | Automatic Dependent Surveillance – Contract. A request to the aircraft does not supply its position. |
| CPDLC | Controller–Pilot Data Link Communications. Supported messages can appear under the packet protocol filter. |
| FFT / MHz / MS/s | Fast Fourier transform, frequency in megahertz and complex sample rate in millions of samples per second. |

## Start tracking

1. Select **Start RX**. The default center is 1545.500 MHz, offset from the 1545.110 MHz reference to avoid DC. Release RX before changing gain or tuning. Closing a tab leaves reception running. Use Release RX before returning the radio to SkyDome.
2. Click a signal to place a shared tracker. The server searches within 3.5 kHz of the saved position for the strongest peak above 6 dB relative to the band median. Nearby signals can attract it. Removing a tracker affects all viewers.

## Changing bands

A valid C grant drops a C marker in the assigning P channel’s color at the assigned receive frequency and links it to the source P channel. Each assigned receive frequency keeps its C number. Matching grants on the same frequency, GES, P source and class within 30 seconds count as repeats. A new assignment updates the source color and resets the repeat count, while earlier grants remain in history. The latest 50 distinct frequencies remain across retunes in server memory. The UTC time is the last grant, not a call duration. A marker alone does not establish an active call. The dB reading compares median central power to nearby spectrum bins.

For native FANS decoding, install [libacars 2](https://github.com/szpajder/libacars) with development headers and pkg-config before configuring CMake. Verify `pkg-config --modversion libacars-2` and build the `fans` target alongside `aero`. Restart the server. The separate worker parses reassembled Classic Aero P-channel text as ground-to-air ARINC 622. Only checksum-valid ADS-C or CPDLC payloads parsed without errors get a decoded view. The packet filter shows the last 50 verified messages across both protocols for this satellite in server memory. Expand the original ACARS text to compare. An ADS-C contract request is a ground instruction. Receiving aircraft position reports requires the return path.

The packet log retains the latest 30 packets and a separate window of 30 with content. JAERO reassembles ACARS text. Other data appears in hex. Messages are presented as plain text to local console viewers.

Optional playback is available for [Docker](Docker-Installation.md) and [native builds](Native-Installation.md#optional-decoder-build). Follow all applicable laws if you use it. Use **Tune to channel** for a carrier outside the receiver window. Confirming retunes the single receiver and interrupts channels outside the new window. **Return to … MHz** appears beside the receiver controls and in C channels. It restores the original center after multiple voice retunes. The server remembers that center across page reloads and automatic retries and server restarts until you return, switch receivers or load another profile. Returning starts reception even after Release RX. Select Listen to monitor one channel at a time. Playback starts at 25% gain and uses 8 kHz mono PCM. Stop audio or close the tab to release the monitor. A receiver disconnect stops playback. No audio is recorded. A stale assignment or an unreceived beam can leave the monitor silent.

[Signal identification and profiles](Signal-Reference.md) · [Aircraft and API settings](Aircraft-Enrichment.md)
