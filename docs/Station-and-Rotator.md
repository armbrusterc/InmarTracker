# Station and pointing

## Location

Open http://127.0.0.1:8787 on the server. Enter latitude and longitude in decimal degrees (south and west negative), ground altitude above mean sea level and antenna height above ground. Both heights use the selected unit. If you already have antenna altitude, set height above ground to zero. The observer height is their sum, used as an approximation of ellipsoid height without a geoid correction.

Settings are in the Git-ignored station.json or Docker station volume. Masking the displayed coordinates provides visual privacy only. Clients receive the values. Saving preserves existing keys. For the XTR1 bridge, set the rx field before startup, for example `{"rx":"192.0.2.2"}`. SoapySDR users can start without a file.

Choose **in view** to see satellites sorted by elevation. The server requests INMARSAT and ALPHASAT by name from [CelesTrak](https://celestrak.org/NORAD/documentation/gp-data-formats.php) every six hours once a location is set. Coordinates stay local. Manual refresh is available after two hours. Failed updates retain cached data. Without a cache the server tries ~/.config/Gpredict/satdata and the optional tle path for 4-F3. Elements more than seven days from the observation are excluded. Positive elevation indicates geometric visibility only. Retired spacecraft can appear. Selecting a satellite previews its angles and available RX plan.

Discovery Drive is optional and off on new installations. Existing drive addresses remain enabled unless you uncheck **Use Discovery Drive** and save. Disabling it stops polling and blocks movement commands. Manual pointing angles are always available for visible targets. Startup never moves the dish. Reception resumes if it was active at shutdown.

Select **Save station**. Choose the desired satellite in the visible list. The plan bar shows the currently loaded satellite. Only the [supported AERO profiles](Signal-Reference.md#aero-profiles-and-discovery) have preset channels.

## Manual pointing

Leave **Use Discovery Drive** clear. Aim the antenna at **Target AZ true** and **EL**. Apply **Load** while idle or **Tune** during reception if the preview differs from the active plan. These buttons operate the receiver only. Never assume a bright peak verifies the selected spacecraft.

## Aim assist

1. In **Broadband**, save the station location and choose a visible satellite. Select **Aim assist** next to its angles. This view never moves the drive or changes receiver settings. Close it to use **Point dish**. If telemetry is available, amber shows the drive position and green shows the target.
2. For rough pointing use the large **true azimuth** and **elevation** dials. Elevation is the beam angle above the horizon. An offset dish can have a different face angle. The dials work with the receiver idle.
3. For fine pointing, start reception on the desired plan. Pick a steady in-band P channel or STD-C carrier. **Custom MHz** accepts a narrow carrier inside the current window. **Auto** uses planned frequencies in view and takes the second strongest when three or more are available, limiting the influence of a single stray peak.
4. Select **Enable tone** and start at low volume. Slowly sweep azimuth, pause at each adjustment, and watch the bar or listen for the highest, fastest beeps. Reverse if the reading falls. Repeat for elevation. Use **Reset peak** for a fresh comparison. Keep gain fixed during a sweep.
5. The meter compares FFT peaks against nearby frequency bins. It shows relative prominence in dB, not calibrated power. A peak can be interference. Confirm reception with valid Aero or STD-C traffic. Stale data silences the tone. Closing the view stops audio and camera capture.

### Phone sight

Open the station in a phone browser over trusted HTTPS. Select **Phone sight** and allow motion access. Hold the phone upright in portrait with its back aimed along the intended beam direction. Optionally choose **Enable rear camera** and allow camera access. Video and sensor readings stay in the browser.

Move the phone toward the green ring until it meets the crosshair. The arrows give angular offsets. A ring at the edge means keep turning. This is a directional guide, not a calibrated camera projection. A phone measures its own orientation and cannot determine the dish angle without physical alignment. Keep clear of moving equipment. Metal can disturb the compass. Check against a known true bearing and enter the difference in **AZ correction**. For example, if the phone reads 86° when facing due east, enter 4°. Without a usable compass the sight reports tilt alone. Use the signal meter for final alignment.

### HTTPS for phone sensors

Ordinary HTTP on a LAN supports manual dials, signal metering and sound. Phone [orientation permissions](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static) and [camera access](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) generally require HTTPS trusted by the phone. The station does not issue certificates.

For an existing TLS reverse proxy, set `INMAR_HTTPS_ORIGIN` to the exact browser origin, including a nonstandard port if used, with no trailing slash or path. For Docker set it in `.env` and rebuild with `docker compose up -d --build --wait` during a reception break. For native use, set the environment variable before starting Node. Use a separate proxy port from the plain HTTP listener.

Example for a station at 192.168.1.50 with a proxy running on the same computer and a certificate trusted by the phone for that IP:

```dotenv
INMAR_HTTPS_ORIGIN=https://192.168.1.50
```

Example [Caddy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) configuration using your own certificate and key files:

```caddyfile
https://192.168.1.50 {
    bind 192.168.1.50
    tls /path/to/cert.pem /path/to/key.pem
    reverse_proxy 127.0.0.1:8787
}
```

Keep the backend on localhost, preserve the original Host and Origin headers, and allow WebSocket upgrades. Open `https://192.168.1.50` on the phone. Do not bypass certificate errors. HTTPS does not add a login. Restrict the proxy to trusted LAN clients and do not expose it to the internet.

## Discovery Drive

In **Station setup**, check **Use Discovery Drive**, enter its reachable local address and save. Confirm that **Actual** updates. If a hold appears, resolve the displayed cause before continuing.

1. Make sure the dish has a clear path, the cables can travel freely and you have exclusive control. A client on the same computer cannot be distinguished from a stale connection. Disable other scheduled controllers first.
2. Choose any visible satellite, select **Point dish**, check both target angles and confirm that travel is clear and no other controller is active. **Confirm move** sends one setpoint after a fresh check of the drive interlocks.
3. If a profile exists, the default checkbox applies it after two successive stationary polls within 0.5° of the commanded angles. The server retunes an active receiver, leaving an idle one idle. Stop, manual tuning, a changed drive setpoint, interlocks, missing telemetry or a three-minute timeout cancel the pending switch. Clear the checkbox to point only. Targets without a profile leave the RX unchanged. A reported Tempest motion hold must clear on the controller before pointing. No motion is queued during a hold. Changing the selection cancels the pending confirmation.
4. Check actual angles against the calculated target. There is no automatic correction or continuous following. Stop drive requests a hold at the current angles. It requires working network and controller connections.

Once the correct plan is active, continue to [first reception](First-Reception.md). If no profile is available, selecting or pointing to a target leaves the old plan in place.
