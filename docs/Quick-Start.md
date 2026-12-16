# First start with a network receiver

Allow about ten minutes for configuration if Docker and your RTL_TCP service are ready. The initial image download and compilation can take longer. Use [the hardware guide](Hardware-Requirements.md) to choose a different input. **XTR1 users and existing installations** should follow [the import instructions](Docker-Installation.md#before-the-first-start) before creating the station volume.

1. Obtain the source archive from the repository and extract it, or copy the repository's clone URL and run `git clone <clone-url> InmarTracker` with the actual URL. Open a terminal in the directory containing `compose.yaml`. On Windows use PowerShell with Docker Desktop in Linux container mode. On macOS start Docker Desktop. On Ubuntu or Debian start Docker Engine with the Compose plugin.
2. Check Docker and build the station.

   ```sh
   docker compose version
   docker compose up -d --build --wait
   docker compose ps
   ```

3. Look for **healthy** and open [the dashboard](http://127.0.0.1:8787) on the station computer. **Idle** is expected. You can stop here to explore without a receiver.

![Simulated first start with numbered station form, receiver controls and Start RX button](images/setup.png)

4. **① Station** — enter your latitude and longitude in decimal degrees. West and south are negative. Choose metres or feet for both heights. Enter ground elevation above mean sea level and antenna height above ground. Leave **Use Discovery Drive** clear for manual pointing. Select **Save station**.
5. Select a visible satellite with an AERO plan. [Aim the antenna](Station-and-Rotator.md) and check that **RX plan** matches. Use **Load** if offered. Selecting a name alone previews it.
6. **② Receiver** — select **RTL_TCP · network** under **RX source**. Replace the example host with the actual address, such as `radio.local:1234`. Start with 2.4 MS/s. Check **Center MHz** against the chosen plan. Only one application should use the receiver.
7. **③ Start RX** — wait for **Receiving** and a scrolling waterfall. Then [check the first decoded message](First-Reception.md). A healthy container alone cannot confirm reception.

When finished, click **Release RX**. Closing the browser leaves the receiver running. Use `docker compose stop` to stop the server. For another computer or iPad, follow [LAN setup](Docker-Installation.md#lan-and-receiver-connectivity).

[Setup problems](Troubleshooting.md) · [All guides](../README.md)
