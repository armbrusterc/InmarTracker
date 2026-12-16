# Aircraft and optional flight lookups

## Start without an API key

Choose **Panels → Aircraft**. Search by registration, flight number or aircraft earth station (AES) address. Select an aircraft for its last 150 nonempty messages on this satellite, including the originating P channels and decoded FANS data. **← Aircraft list** returns to the search. Up to 1,024 identifiers per satellite are held in memory. A restart clears message history. Cached lookups can reappear as the station hears each aircraft again.

The latest flight number explicitly labeled in the message history takes precedence. An asterisk marks a supplemental public registration or flight number. An AES match alone is tentative. Check the report timestamp and be wary of reused flight numbers and changes of aircraft. Public information never changes decoded text.

| Action | What the station requests |
| --- | --- |
| Leave Auto enrich off | No background checks. **Look up flight** or **Refresh** requests data for one aircraft. |
| Enable **Auto enrich** | Check aircraft in the active profile using the public directory and decoded flight numbers. The queue continues with all browsers closed. |
| Open a row with Auto enrich on | Check for a live ADS-B report once, subject to caching. Incoming packets do not repeatedly trigger position requests. |
| Enable FlightAware background use as well | Try an active flight by registration when the directory has no route. This can process many aircraft immediately. |
| Manually request a flight when ADSB.lol is unavailable or capped | Use the configured paid fallback if permitted by both limits. An ordinary empty response does not trigger a paid request. |

The station shares the switch and results with all viewers. Disabling the switch stops new background work. A pending lookup may finish. The station sends aircraft identifiers and flight numbers or callsigns to [adsbDB](https://www.adsbdb.com/), [ADSB.lol](https://www.adsb.lol/) and the optional provider as needed. It excludes message bodies and station coordinates. ADSB.lol data is provided under [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).

## Add a provider on the station computer

1. Get an API credential from [FlightAware AeroAPI](https://www.flightaware.com/commercial/aeroapi/) or [Flightradar24](https://fr24api.flightradar24.com/). A tracking website password or feeder sharing key will not work.
2. On the computer running the station, open <http://127.0.0.1:8787>. In the **Aircraft** list, scroll to the top and select **Flight APIs**. This control is hidden on LAN clients.
3. Select one provider and enter the API key. For the separate **Station setup code**, open `flight-admin.txt` in the native station data directory. On Docker run the following from the project directory in a private terminal.

   ```sh
   docker compose exec inmartracker cat /data/flight-admin.txt
   ```

4. Set **Requests per 24h**, **Monthly cap (USD)** and **Estimated USD per request**. Keep the monthly cap or estimated rate at zero to save the key with paid requests paused. Leave background use unchecked until you have verified your account terms and usage.
5. Enter the setup code and select **Save fallback**. Check the provider name and counters above the list. Saving validates settings locally. It does not confirm provider acceptance. Compare actual usage in the provider portal after the first lookup.
6. To change limits, keep the same provider and leave the saved key field blank. To remove the key, choose **Free only**, enter the setup code and save. Cached results remain until expiry.

The server stores one API key in `flight-provider.json` with owner-only permissions and no encryption. Docker keeps this file and the setup code in `/data`. Protect the volume and its backups. Never include either credential in a screenshot, issue, repository or chat. The setup code protects provider configuration. Anyone who can reach the dashboard can still trigger lookups.

## Choose a spending limit

Check your plan before enabling paid access. [FlightAware's pricing table](https://www.flightaware.com/commercial/aeroapi/) lists a Personal allowance of $5 per month, or $10 for eligible ADS-B feeders, and a rate of 10 result sets per minute. Confirm eligibility in the account portal. [FR24's FAQ](https://fr24api.flightradar24.com/docs/faq) describes separate API subscriptions and no free feeder API access.

For FlightAware use the fee for one `GET /flights/{ident}` result set. The app requests one page. At a hypothetical $0.005 per request, a $5 cap allows 1,000 estimated attempts in a month, subject to the rolling daily limit. For FR24, calculate the cost of one full position using [your credit plan](https://fr24api.flightradar24.com/docs/credit-overview/). FR24 position lookups are manual only.

**The station cannot guarantee your bill.** It reserves the configured estimate before each paid request, including failures. Failed attempts count. It does not query your balance or subtract allowances. Other applications and provider pricing changes can affect the actual total. The daily counter rolls over 24 hours. The monthly estimate resets at 00:00 UTC on the first day of the month. Both survive restarts and provider changes.

The station enforces a shared FlightAware Personal limit of 10 attempts per rolling 60 seconds across profiles and viewers. It requests at most one page per lookup. Background requests wait at least six seconds after the previous FlightAware attempt. Manual requests can use remaining slots. If the window is full, the Aircraft list shows a countdown. Retry a manual lookup after the countdown. Background lookups resume automatically and free directory checks continue.

The minute window survives restarts and provider changes. Cache hits and requests joining the same lookup consume no additional slots. An HTTP 429 pauses FlightAware for at least one minute, honoring a longer Retry-After interval or using 15 minutes when the header is missing. Other stations and applications using the account are outside this limiter. Monitor the provider portal for total account usage.

## Cache and refresh behavior

| Information | Retention or refresh |
| --- | --- |
| Successful directory lookup | 90 days |
| Missing registration | One day |
| Directory route | Six hours |
| Active FlightAware flight | Estimated arrival, up to 24 hours. Without a usable arrival, 30 minutes. |
| ADS-B or FR24 position response | One minute. Older snapshots may still appear with a timestamp. |
| Combined lookup result | Up to 24 hours on disk. A new decoded flight number invalidates the previous flight association. |

Without an active route, new traffic can prompt a background check after 30 minutes. The station limits ADSB.lol requests to 450 per rolling day. The private `flight-cache.jsonl` holds up to 12,000 entries including public responses, identifiers and request times. Expired records are ignored and removed during compaction at startup or every 2,000 writes. Keep the [station volume](Backup-and-Restore.md) when updating.
