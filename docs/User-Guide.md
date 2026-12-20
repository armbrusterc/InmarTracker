# Operator guide

[Follow the numbered screen tour](First-Reception.md) for a first session. Changes to tuning, trackers, the drive and automatic enrichment affect the station. Packet filters, the active layout and selected aircraft are local to the viewer.

Station commands show brief notifications in the lower right. Select **×** to dismiss one. Receiver retunes, dish moves, vessel unlinking and changes to existing shared layouts open a confirmation dialog. Select **Cancel** or press **Esc** to leave the action unconfirmed. **Stop drive** remains a single action. Check the live receiver and drive indicators to verify that commands completed.

## Workspaces

- **Broadband** contains station setup, dish pointing, receiver settings, spectrum, signal tracks and the track register. Use [Aim assist](Station-and-Rotator.md#aim-assist) for large aiming dials, phone guidance and a signal tone. The status strip reports Aero and STD-C decoder activity. Valid STD-C packets include network control traffic, so a rising packet count can accompany an empty SafetyNET inbox.
- **Aero** stacks P and C channels beside a tall packet log, with aircraft below. Choose **Panels → All Aero panels** to include assignments and diagnostics. A tracker selected in Broadband can filter the Aero packet log.
  The header reports live P channels and valid units in the current band. Use **Panels → Aero diagnostics** for a focused layout or add individual panels to an existing layout. Aero counters follow the profile and center frequency. FANS and voice totals run from server startup across tunings. Skipped ACARS bodies may simply lack FANS data. Voice counts audio blocks queued for delivery, independent of playback.
- **STD-C** contains decoder diagnostics, network activity and the SafetyNET inbox, map and reader. Switching screens alone never retunes the receiver.

All three screens remember separate panel arrangements on this browser. Named layouts remain shared. STD-C retains your saved SafetyNET layouts. Choose **Panels → All panels** for the expanded grid or **Diagnostics**, **Network** or **SafetyNET** for a focused view. Drag and resize its broadcast list, map and reader like any other panel. You can recall an older mixed layout on Broadband or Aero. Station and receiver controls are available only on Broadband. Use **Panels → Reset layout** to restore the current screen's defaults.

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

## Sorting live lists

Click or tap a column heading to sort, then tap again to reverse it. In a scrolling list, use the short row of headings above the entries. **RX ↓** displays newest first and **RX ↑** displays oldest first. The aircraft list uses **UTC** for the same action. For a tracker or station, RX uses the most recent observation. Entries without a recorded time stay at the bottom.

Each list keeps its own order during live updates. Sorting affects only your view and preserves filters, tracker numbers and the existing history limits. Sorting the terminal registry orders all matching results before showing the first page.

## Start tracking

1. Select **Start RX**. The default center is 1545.500 MHz, offset from the 1545.110 MHz reference to avoid DC. Release RX before changing gain or tuning. Closing a tab leaves reception running. Use Release RX before returning the radio to SkyDome.
2. Click a signal to place a shared tracker. The server searches within 3.5 kHz of the saved position for the strongest peak above 6 dB relative to the band median. Nearby signals can attract it. Removing a tracker affects all viewers.

## Changing bands

A valid C grant drops a C marker in the assigning P channel’s color at the assigned receive frequency and links it to the source P channel. Each assigned receive frequency keeps its C number. Matching grants on the same frequency, GES, P source and class within 30 seconds count as repeats. A new assignment updates the source color and resets the repeat count, while earlier grants remain in history. The latest 50 distinct frequencies remain across retunes in server memory. The UTC time is the last grant, not a call duration. A marker alone does not establish an active call. The dB reading compares median central power to nearby spectrum bins.

For native FANS decoding, install [libacars 2](https://github.com/szpajder/libacars) with development headers and pkg-config before configuring CMake. Verify `pkg-config --modversion libacars-2` and build the `fans` target alongside `aero`. Restart the server. The separate worker parses reassembled Classic Aero P-channel text as ground-to-air ARINC 622. Only checksum-valid ADS-C or CPDLC payloads parsed without errors get a decoded view. The packet filter shows the last 50 verified messages across both protocols for this satellite in server memory. Expand the original ACARS text to compare. An ADS-C contract request is a ground instruction. Receiving aircraft position reports requires the return path.

The packet log retains the latest 30 packets and a separate window of 30 with content. JAERO reassembles ACARS text. Other data appears in hex. Messages are presented as plain text to local console viewers.

Optional playback is available for [Docker](Docker-Installation.md) and [native builds](Native-Installation.md#optional-decoder-build). Follow all applicable laws if you use it. Use **Tune to channel** for a carrier outside the receiver window. Confirming retunes the single receiver and interrupts channels outside the new window. **Return to … MHz** appears beside the receiver controls and in C channels. It restores the original center after multiple voice retunes. The server remembers that center across page reloads and automatic retries and server restarts until you return, switch receivers or load another profile. Returning starts reception even after Release RX. Select Listen to monitor one channel at a time. Playback starts at 25% gain and uses 8 kHz mono PCM. Stop audio or close the tab to release the monitor. A receiver disconnect stops playback. No audio is recorded. A stale assignment or an unreceived beam can leave the monitor silent.

[Signal identification and profiles](Signal-Reference.md) · [Aircraft and API settings](Aircraft-Enrichment.md)

## STD-C network monitoring

The **Packet log** retains the latest 200 packet descriptors for the active satellite profile. Pause freezes the list for this viewer while decoding continues. Times are UTC. Filter by packet type, EGC or failed checksums. Addressed entries link to their terminal when the Terminals panel is visible. Private message bodies and raw payloads are excluded.

**Decoder diagnostics** reports counts since the profile monitor started. **Traffic activity** counts valid packets by type for the last 60 seconds and the monitor lifetime. These per-profile counters survive receiver reconnects but reset with the server. The header shows receiver session totals, which can differ after a reconnect or upgrade.

- With valid packets and zero EGC fragments, no checksum-valid EGC fragments have reached the assembler during this interval.
- Check **Other services** and **Other formats** for packets outside the supported public text subset. **Address errors** counts truncated address or EGC checksum fields. The reader shows the C2 service code followed by the land earth station ID and area address in hex. **Missing start**, **Incomplete** and **Split errors** indicate assembly problems. **Frame gaps** counts discontinuities, not the exact number of missing frames.
- **Accepted EGC** counts accepted texts including repeats. The SafetyNET inbox folds matching repeats and can contain fewer rows. An empty inbox does not establish that no warnings exist.

**Network status** displays the last bulletin board. **Station directory** lists observed ocean-region and land station codes and advertised services. **Channel register** distinguishes the received preset from advertised station, signalling and assignment frequencies. Uplinks are references only. None of these observations retunes the receiver.

### Terminals and vessel mappings

Open **STD-C → Panels → Terminals + log** or enable **Terminals** in a custom layout. A station-wide S number identifies each six-digit hexadecimal forward MES ID. The registry starts with newly received, checksum-valid signalling. Earlier versions discarded terminal addresses, so older log entries cannot be linked retroactively.

Select an S number to see first and last reception, associated land stations, cumulative counts and the last 150 packet events. These include individual polls, confirmations, assignments, announcements, login and logout acknowledgements, message status and status requests. Each reception counts, including repeated transmissions. The registry stores metadata only. An MES address can belong to a land terminal. It does not establish a vessel identity or position.

Use **Associate vessel** on a terminal or **Add mapping** to enter a known ID before it is heard. **Edit mapping** can correct or remove the association without deleting packet history. Add a source or note to document the match. All viewers on the trusted station network can read and edit mappings. No external lookup is performed.

**Import** accepts UTF-8 CSV or a JSON array, from a file or pasted text. Use up to 2,000 records and 1 MiB per import. Supply a six-digit hex `mes` (optional `0x` prefix) and at least one of `name`, `mmsi`, `imo`, or `callsign`. Use strings to preserve leading zeros. MMSI and IMO are checked for nine and seven digits respectively. These synthetic examples show both formats.

```csv
mes,name,mmsi,imo,callsign,source
00ABCD,"Example, One",001234567,,TEST,Training
```

```json
[{"mes":"00ABCD","name":"Example, One","mmsi":"001234567","callsign":"TEST","source":"Training"}]
```

Review the preview and confirm the import. Duplicate IDs within a file or invalid rows reject the entire batch. Existing associations are skipped. Resolve conflicts individually with **Edit mapping**. Keep the station database and mapping files private.

## SafetyNET maritime broadcasts

Choose **STD-C** beside **Aero** for the maritime workspace. Search or
filter broadcasts on the left and select a message to open its map and full text.
Switching workspaces leaves the radio alone. The built-in STD-C decoder
starts automatically when the active satellite profile has an EGC preset inside
the receiver band. No external decoder, additional service or UDP port is required.

With an active receiver, select **Tune STD-C**, then **Confirm retune** to move the shared
receiver if the channel is outside the current band. The receiver center is
100 kHz above the preset to keep the carrier away from the DC spike. For
4-F3 the reference carrier is 1537.700 MHz. **Return to … MHz** restores
your saved band. Narrow receivers will miss Aero traffic while tuned away.
A sufficiently wide receiver can decode both in the same window.
Profiles without a preset show **No STD-C preset**.

Allow about 20 seconds for initial frame synchronization. Valid packet counts
include the bulletin board and other control packets. They do not imply a new
public broadcast. Verify satellite, antenna pointing, frequency and gain if
the display remains on **Searching for STD-C**. Only checksum-verified
packets on supported public EGC text services enter the inbox.

The map plots numbered amber points for latitude/longitude pairs in the selected text. Select a marker, a rig name in **Reported positions**, or an underlined coordinate in the reader to zoom. **Fit area** restores the full message view. Teal outlines show the addressed broadcast area, which may differ from the reported locations. Named areas can have markers without a boundary.

The parser recognizes hemisphere-qualified decimal degrees, degrees and minutes, and degrees/minutes/seconds. Points reflect the transmitted text, may describe past or planned activity, and are unverified. Check the original message for context. Do not use this display for navigation or distress watch.

Ordinary messages and other EGC services are discarded. The
inbox keeps the latest 100 entries in memory and folds exact repeats over
a six-hour window. The map shows validated rectangular and circular broadcast
addresses over a bundled [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)
basemap derived from QGIS World Map (Natural Earth v4.1). Rectangular extents are in degrees
and circular radii in nautical miles (Inmarsat C SDM CD004, vol. 4 ch. 3 §3.10.1.7).
When a broadcast supplies only a named region, no boundary is guessed. Receipt
times are the station's clock, not publisher issue times. History is
cleared on restart. A decoder's final packet cannot prove that earlier
fragments arrived; this is not an approved navigation or distress receiver.

[Inmarsat SafetyNET](https://www.inmarsat.com/safety/maritime-rescue-co-ordination-centres/safetynet/) ·
[SatDump's STD-C parser](https://github.com/SatDump/SatDump/blob/master/plugins/inmarsat_support/stdc/module_stdc_parser.cpp)

### Stack panels in one column

In **Panels → Row placement**, choose **Under P channels** for C channels. Both share a column and the packet log beside them spans their combined height. Choose a numbered row to separate them again. Use **Channels + tall log** on Aero to arrange these three panels together and keep the remaining panels below. Stacking works on all workspaces. Named layouts remember stacks, and narrow phone screens display them in reading order.

### Change the number of columns

Under **Panels → Columns per row**, increase a row’s count to bring columns up from following rows. Reduce it to move trailing columns into a new row. A stack moves as one column. For precise placement, choose **Right of** in **Row placement**. Drag a vertical divider to adjust widths in that row. Narrow screens wrap extra columns automatically.
