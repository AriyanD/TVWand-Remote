# TV driver architecture

PulseCast keeps UI controls transport-agnostic. Protocol-specific code lives in `src/drivers`; Android networking and Bluetooth HID are implemented through the local Capacitor plugin in `packages/capacitor-android-tv`.

## Current implementation status

- [x] Typed driver contract, device model and capability-aware remote client
- [x] Connection manager and saved-device metadata
- [x] TV picker UI with separate Bluetooth and Wi-Fi connection journeys, transport-filtered discovery, saved devices, Wi-Fi manual IP entry and driver-aware errors
- [x] Android native NSD/mDNS discovery for `_androidtvremote2._tcp.`
- [x] Android TV Remote v2 pairing on TCP 6467, persistent client identity, pinned TV certificate and TLS control channel on TCP 6466
- [x] Protobuf varint framing, D-pad/navigation, volume, channel, media key injection and IME text entry
- [x] Android Bluetooth HID Device mode: phone advertises as a keyboard/remote, the app can scan for nearby devices and initiate Android system pairing, then connects to the bonded TV
- [x] Bluetooth HID keyboard, navigation, consumer-control, relative mouse/pointer and system-power reports
- [x] Optional gyroscope air-mouse mode using phone motion sensors; touch trackpad remains available
- [x] Android TV Remote v2 voice sessions: hold-to-talk microphone streaming (PCM 16-bit mono at 8 kHz) when the TV advertises voice support
- [x] Microphone audio streaming on Android TV Remote v2 only; generic Bluetooth HID does not expose a microphone button
- [ ] Physical Android TV / Google TV validation, including reconnect behaviour across TV models
- [ ] Physical Bluetooth HID validation across phone chipsets and TV brands
- [ ] Samsung Tizen WebSocket pairing and key/text input
- [ ] LG webOS SSAP pairing, pointer and text input
- [x] Android native SSDP discovery and Roku ECP key/text transport
- [ ] Roku physical-device validation and per-model capability verification
- [ ] Fire TV ADB transport and iOS Wi-Fi drivers

**Important:** Bluetooth HID requires Android 9+ and a phone whose Bluetooth stack exposes the HID Device profile. The phone must be made discoverable. On Android 12+, the app requests Nearby Devices permission for scanning; on Android 11 and older, Bluetooth discovery also requires Location permission and Location services to be enabled. The app can initiate Android's system pairing flow for discovered devices, but some TV models still require pairing to be confirmed or started from the TV's Bluetooth settings. Android 12+ also requires the Nearby Devices runtime permission. The app cannot silently pair with a TV or guarantee every TV accepts a generic HID keyboard. Bluetooth keyboard text entry currently uses a US keyboard layout; unsupported characters are rejected rather than silently corrupted. Direct access to the phone clipboard is not available through generic Bluetooth HID. Instead, the app keyboard provides a paste-ready text field: paste into that field using Android's clipboard UI, then tap Send. Text is emitted as sequential HID key presses (up to 512 characters per send), not as a native clipboard paste; the TV must accept standard keyboard input. Mouse movement uses relative HID reports and supports left/right clicks. The touch surface preserves a 16:9 aspect ratio. An optional Motion mouse toggle uses the phone gyroscope's angular velocity (yaw/pitch) to generate relative pointer movement; motion mode is opt-in, can be switched off at any time, and remains subject to sensor availability, permission prompts on platforms that require them, sensitivity tuning and gyro drift. Left click is the primary select/activate action for TV pointer interfaces; right click is retained for computer hosts and may be ignored by some TV firmware. The same Bluetooth HID profile is usable by a computer as a standard keyboard/mouse, so no separate computer transport is required. Voice is not exposed for generic Bluetooth HID because HID cannot stream microphone audio. The in-app microphone is shown only when Android TV Remote v2 negotiates voice support; in that mode the app records from the phone microphone and streams PCM audio while the button is held. Channel, input, power and other consumer actions still depend on the TV firmware recognizing their standard HID usages. The current Bluetooth implementation has not yet been validated on physical hardware.

The Android TV Remote v2 code path compiles, but has not yet been verified against a physical TV. A successful CI build is not hardware validation. The Android TV Remote v2 driver advertises voice only when the TV negotiates the voice feature; hold the microphone button to stream phone microphone audio. Android microphone permission is requested on first use. Pointer remains unavailable. The current UI dims those controls and explains the supported alternative when tapped. Roku ECP discovery and basic key/text transport are implemented on Android, but still need physical-device validation; Roku pointer and voice capabilities are not advertised.

## Android setup

The Android platform directory is generated by Capacitor and is not committed in this repository yet. From the project root, run:

```bash
npm install
npx cap add android
npx cap sync android
```

The local plugin is installed from `packages/capacitor-android-tv` and is auto-registered by Capacitor during sync. Open the generated project with Android Studio after sync.

## Bluetooth HID troubleshooting

- **Bluetooth mouse compatibility:** the HID descriptor uses the standard three-byte relative mouse report (buttons, X, Y), without a wheel field or extended buttons, to match the boot-mouse layout accepted by more TV HID hosts. The UI does not expose a generic Bluetooth *Input/Source* command because `0x01A2` is *AL Select Task Application*, not TV input selection. Back is sent as keyboard `Escape` (`0x29`) as a compatibility fallback for Android TV hosts that ignore the Consumer `AC Back` selector. Home uses Consumer `AC Home` (`0x0223`), which Android maps to `KEYCODE_HOME`; `Media Select Home` (`0x009A`) maps to DVR on Android and is intentionally not used. Forward is no longer exposed in the UI. Volume, channel, media and Menu controls use a separate variable-bit report matching their OOC/OSC/RTC Usage Types; they are not sent as a selector array.
- **Discover and pair in the app.** Open the Bluetooth connection picker, enable Bluetooth remote mode, and choose Scan for new devices. Select the TV when it appears; Android handles the system bond prompt. Keep the TV's Bluetooth menu open if it is not discoverable. If discovery is unavailable or the TV does not appear, pair from the TV's Bluetooth settings and refresh the paired-device list. If the connection or pointer behaves incorrectly, remove the phone from the TV's Bluetooth list and remove the TV from Android's paired devices, then pair again.
- **Re-pair after updating the app.** The TV caches the HID report descriptor at pairing time. If the pairing predates a descriptor change (for example the mouse or system-control report), the TV keeps using the old one and ignores those reports. Remove the phone from the TV's Bluetooth list *and* the TV from Android's paired devices, then pair again.
- `adb logcat -s PulseCastHID` shows the HID state machine: connection states, `SET_PROTOCOL` (boot vs report mode), `GET_REPORT` / `SET_REPORT` requests from the TV, and reconnect attempts.
- The plugin keeps retrying a dropped link (1.5 s, 3 s, 6 s, 10 s, 15 s) until the user disconnects or the TV removes the pairing. The UI shows "reconnecting" during that time instead of a stale "connected". Once a TV connection is established, a native Android foreground service displays an ongoing notification, holds a partial CPU wake lock, and (for Wi-Fi Remote v2) a Wi-Fi high-performance lock. This keeps the connection-owning process and radio active when the screen turns off or the app is sent to the background / removed from Recents. These locks increase battery use and are released when the user explicitly disconnects. Android force-stop, process termination by the system, Bluetooth being disabled, or network loss can still end a session; the service cannot guarantee connectivity in those cases.
- The app requests Android's system Bluetooth-enable prompt when Bluetooth is off, then automatically reconnects to the most recently used saved Bluetooth host. For first-time pairing, use *Enable Bluetooth remote mode* to make the phone discoverable.

## Security and platform rules

- Store only non-secret TV metadata in the current saved-device store.
- Never store pairing codes, access tokens, private keys or client certificates in local storage or logs.
- Roku discovery uses SSDP and Roku control uses the local ECP HTTP service on port 8060. Commands are restricted to ECP keypress paths; no credentials are requested or stored.
- The Android TV client identity is persisted in an app-private PKCS12 store. On Android 6+ the store is encrypted with an AES key held by Android Keystore; Android 5.1 uses app-private internal storage.
- Android NSD discovery runs natively. It searches for `_androidtvremote2._tcp.`; manual IP remains necessary on networks that block multicast.
- The pairing channel accepts the TV's self-signed certificate only during explicit user-approved pairing. The resulting certificate is stored and pinned for subsequent control-channel connections.
- Bluetooth HID is Android-only. It uses Android's public HID Device profile; it does not attempt to bypass system pairing or permission prompts.
- Remote v2 voice is negotiated per TV and streams microphone audio from the phone only while the user holds the in-app microphone button; audio data is not logged or persisted. The microphone control is hidden for transports that cannot stream audio (including generic Bluetooth HID). Remote v2 pointer remains unavailable.

## Protocol reference

Android TV Remote v2 uses mutual TLS and protobuf messages with varint-delimited framing. The pairing channel uses TCP 6467 and the remote-control channel uses TCP 6466. Voice uses the negotiated Remote v2 voice session messages and streams 16-bit mono PCM at 8 kHz while the user holds the microphone control. Pairing is based on a six-character hexadecimal code displayed by the TV. The client certificate and paired TV certificate are reused across app sessions.

## Adding a driver

1. Implement `TvDriver` and return a `RemoteClient` whose capabilities accurately describe the protocol.
2. Implement bounded discovery with cancellation and clean socket teardown.
3. Pair explicitly where the TV requires user approval; never bypass the TV's consent prompt.
4. Register the driver only on supported native platforms.
5. Add protocol tests with a local mock server and document hardware validation separately.
