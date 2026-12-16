# Station and pointing

## Location

Open http://127.0.0.1:8787 on the server. Enter latitude and longitude in decimal degrees (south and west negative), ground altitude above mean sea level and antenna height above ground. Both heights use the selected unit. If you already have antenna altitude, set height above ground to zero. The observer height is their sum, used as an approximation of ellipsoid height without a geoid correction.

Settings are in the Git-ignored station.json or Docker station volume. Masking the displayed coordinates provides visual privacy only. Clients receive the values. Saving preserves existing keys. For the XTR1 bridge, set the rx field before startup, for example `{"rx":"192.0.2.2"}`. SoapySDR users can start without a file.

Choose **in view** to see satellites sorted by elevation. The server requests INMARSAT and ALPHASAT by name from [CelesTrak](https://celestrak.org/NORAD/documentation/gp-data-formats.php) every six hours once a location is set. Coordinates stay local. Manual refresh is available after two hours. Failed updates retain cached data. Without a cache the server tries ~/.config/Gpredict/satdata and the optional tle path for 4-F3. Elements more than seven days from the observation are excluded. Positive elevation indicates geometric visibility only. Retired spacecraft can appear. Selecting a satellite previews its angles and available RX plan.

Discovery Drive is optional and off on new installations. Existing drive addresses remain enabled unless you uncheck **Use Discovery Drive** and save. Disabling it stops polling and blocks movement commands. Manual pointing angles are always available for visible targets. Startup never moves the dish. Reception resumes if it was active at shutdown.

Select **Save station**. Choose the desired satellite in the visible list. The plan bar shows the currently loaded satellite. Only the [supported AERO profiles](Signal-Reference.md#aero-profiles-and-discovery) have preset channels.

## Manual pointing

Leave **Use Discovery Drive** clear. Aim the antenna at **Target AZ true** and **EL**. Apply **Load** while idle or **Tune** during reception if the preview differs from the active plan. These buttons operate the receiver only. Never assume a bright peak verifies the selected spacecraft.

## Discovery Drive

In **Station setup**, check **Use Discovery Drive**, enter its reachable local address and save. Confirm that **Actual** updates. If a hold appears, resolve the displayed cause before continuing.

1. Make sure the dish has a clear path, the cables can travel freely and you have exclusive control. A client on the same computer cannot be distinguished from a stale connection. Disable other scheduled controllers first.
2. Choose any visible satellite, select **Point dish**, check both target angles and confirm that travel is clear and no other controller is active. **Confirm move** sends one setpoint after a fresh check of the drive interlocks.
3. If a profile exists, the default checkbox applies it after two successive stationary polls within 0.5° of the commanded angles. The server retunes an active receiver, leaving an idle one idle. Stop, manual tuning, a changed drive setpoint, interlocks, missing telemetry or a three-minute timeout cancel the pending switch. Clear the checkbox to point only. Targets without a profile leave the RX unchanged. A reported Tempest motion hold must clear on the controller before pointing. No motion is queued during a hold. Changing the selection cancels the pending confirmation.
4. Check actual angles against the calculated target. There is no automatic correction or continuous following. Stop drive requests a hold at the current angles. It requires working network and controller connections.

Once the correct plan is active, continue to [first reception](First-Reception.md). If no profile is available, selecting or pointing to a target leaves the old plan in place.
