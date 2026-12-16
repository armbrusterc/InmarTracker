# Troubleshooting by symptom

First record the dashboard version, OS, input type, sample rate and exact status. On Docker run `docker compose ps` and `docker compose logs --tail=50` from the project directory. Remove private addresses, station coordinates, identifiers, payloads and credentials before sharing diagnostics.

| Symptom | Check next |
| --- | --- |
| Build fails before the dashboard appears | Verify Docker is running Linux containers, Compose v2 is installed and the network permits package and source downloads. Use `docker compose --progress plain build` for the failing step. |
| Port 8787 already in use | Stop the other native or Compose instance before starting a replacement. The server checks its HTTP host and port. |
| Healthy container, blank waterfall | Open the local dashboard and check **Start RX**. Health checks test HTTP. An idle receiver produces no waterfall. |
| XTR1 asks for rx or RTL_TCP reports a wrong header | XTR1 and RTL_TCP use different protocols even on port 1234. Check [input setup](SDR-Configuration.md) and the station file in the active data directory. |
| Reconnecting or timeouts | Release competing clients. Verify the address from the station network, check USB power and cabling, then lower the sample rate if supported. A Docker container has its own localhost. |
| Driver missing or no USB device | Verify the Soapy module and device permissions. On Docker Desktop try network input or native USB. A listed driver does not confirm a connected radio. |
| No visible satellites | Check coordinates and signs, date and time, internet reachability and TLE age. Open **in view** and inspect the catalog. |
| Point dish disabled | Check **Use Discovery Drive**, the selected target and the displayed **POINTING HOLD**. Resolve other control sessions and telemetry or drive issues before moving. Manual pointing needs no drive. |
| Peaks but no live P channels | Check pointing, active RX plan, band edges, receiver gain and frequency correction. On native builds verify that the **aero** worker was built. A U signal can belong to another service. |
| Live P channel but no messages | Clear the source and protocol filters. Temporarily turn off **Hide empty**. Control units can arrive without text. Aircraft rows require identifiable messages with content. |
| No FANS data | Check the Packet log help for decoder availability. The native build needs libacars. A valid ACARS message may contain no ADS-C or CPDLC data. |
| Lost the original spectrum | Choose **Return to … MHz** after a voice retune. Receiver and profile changes clear the saved center. |
| Flight APIs missing | Use the station computer at <http://127.0.0.1:8787>. Open the Aircraft list and scroll to the top. Refresh after upgrades. |
| Paid lookups paused | Check the daily limit, monthly cap, unit price and provider status. Zero pricing or budget pauses them. Confirm account usage before raising a limit. |
| iPad fails but local access works | Check [LAN configuration](Docker-Installation.md#lan-and-receiver-connectivity), the current host address and Wi-Fi. Use explicit HTTP. If a private tab works, clear site data for the station first. Browser preferences may reset. |
| A panel disappeared | Open **Panels** and re-enable it or choose **Reset layout**. Unsaved layout edits may be lost. |

## Receiver recovery

Timeouts, unexpected disconnects and temporary network failures retry after 2, 4, 8, 16 and then 30 seconds. Release RX cancels pending retries. A busy response during recovery waits for the receiver to become available. An initial busy response or invalid tuning stops acquisition. Each retry uses the original frequency and gain and starts fresh DSP workers. P channels remain stale until new valid signaling arrives. Browser WebSocket recovery runs separately. Reconnection never sends a drive command.
