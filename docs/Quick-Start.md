# First start with a network receiver

**New here?** [Copy the commands for your computer](Install.md). If the dashboard is open, skip to [station setup](#configure-your-station).

Allow about ten minutes for configuration if Docker and your RTL_TCP service are ready. The initial image download and compilation can take longer. Use [the hardware guide](Hardware-Requirements.md) to choose a different input. **XTR1 users and existing installations** should follow [the import instructions](Docker-Installation.md#before-the-first-start) before creating the station volume.

1. Obtain the source archive from the repository and extract it, or copy the repository's clone URL and run `git clone <clone-url> InmarTracker` with the actual URL. Open a terminal in the directory containing `compose.yaml`. On Windows use PowerShell with Docker Desktop in Linux container mode. On macOS start Docker Desktop. On Ubuntu or Debian start Docker Engine with the Compose plugin.
2. Check Docker and build the station.

   ```sh
   docker compose version
   docker compose up -d --build --wait
   docker compose ps
   ```

3. Look for **healthy** and open [the dashboard](http://127.0.0.1:8787) on the station computer. **Idle** is expected. You can stop here to explore without a receiver.

## Configure your station

![Simulated first start with numbered station form, receiver controls and Start RX button](images/setup.png)

4. **① Station** — enter your latitude and longitude in decimal degrees. West and south are negative. Choose metres or feet for both heights. Enter ground elevation above mean sea level and antenna height above ground. Leave **Use Discovery Drive** clear for manual pointing. Select **Save station**.
5. Select a visible satellite with an AERO plan or STD-C preset for the service you want. [Aim the antenna](Station-and-Rotator.md) and check that **RX plan** matches. Use **Load** if offered. Selecting a name alone previews it.
6. **② Receiver** — select **RTL_TCP · network** under **RX source**. Replace the example host with the actual address, such as `radio.local:1234`. Start with 2.4 MS/s. Check **Center MHz** against the chosen plan. Only one application should use the receiver.
7. **③ Start RX** — wait for **Receiving** and a scrolling waterfall. Then [choose a decoder](#choose-a-decoder) and check its counters. A healthy container alone cannot confirm reception.

When finished, click **Release RX**. Closing the browser leaves the receiver running. Use `docker compose stop` to stop the server. For another computer or iPad, follow [LAN setup](Docker-Installation.md#lan-and-receiver-connectivity).

[Setup problems](Troubleshooting.md) · [All guides](../README.md)

## Choose a decoder

Docker includes the AERO, FANS and STD-C decoders. The station runs the applicable decoders automatically. Switching workspaces changes the display and leaves the receiver tuned where it was.

| What you want to monitor | Where to start | How to verify reception |
| --- | --- | --- |
| Aircraft assignments and ACARS | Open **Aero** with P channels in the receiver band. | Look for live P channels and increasing valid units. Check the [first reception guide](First-Reception.md) if they stay at zero. |
| ADS-C and CPDLC | Open **Aero → Panels → Aero diagnostics**. The FANS decoder processes eligible ACARS bodies using libacars. | Check **Submitted**, **ADS-C** and **CPDLC**. Ordinary ACARS messages can increase **Skipped** without a decoding fault. |
| Maritime network activity | Open **STD-C**. If the preset is outside the receiver band, select **Tune STD-C** and confirm. | Look for **STD-C synchronized**, advancing frames and valid packets. Open the [terminal registry](User-Guide.md#terminals-and-vessel-mappings) to associate known MES IDs with vessels. |
| SafetyNET broadcasts | In **STD-C**, choose **Panels → SafetyNET** to see the inbox, map and reader. | Network polls can arrive long before a complete supported broadcast. Check [STD-C diagnostics](User-Guide.md#std-c-network-monitoring) while waiting. |

**Retuning affects all viewers.** A narrow receiver may cover only one service at a time. Use **Return to** followed by the original frequency when that button appears. The native STD-C decoder needs no SatDump installation. An [optional UDP input](Docker-Installation.md#optional-safetynet-input) is available for existing setups. Reception can be incomplete. Do not rely on this display for navigation or distress monitoring.

For a [native installation](Native-Installation.md#build-and-verify), the basic build includes STD-C. Follow the [optional decoder build](Native-Installation.md#optional-decoder-build) for AERO and FANS. Voice monitoring is opt-in. Follow applicable laws if you enable it.
