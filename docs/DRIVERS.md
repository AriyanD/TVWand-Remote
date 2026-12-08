# TV driver architecture

PulseCast keeps UI controls transport-agnostic. Add protocol support by implementing `TvDriver` in `src/drivers` and registering it with `connectionManager.registerDriver(driver)` during native platform initialization.

## Current implementation status

- [x] Typed driver contract, device model and capability-aware remote client
- [x] Connection manager, saved-device metadata and explicit Demo mode
- [x] TV picker UI, saved devices, manual IP entry and driver-aware errors
- [ ] Android NSD/mDNS and SSDP discovery
- [ ] Android TV Remote Protocol v2 (TLS client identity, pairing and protobuf messages)
- [ ] Samsung Tizen WebSocket pairing and key/text input
- [ ] LG webOS SSAP pairing, pointer and text input
- [ ] Roku ECP HTTP transport
- [ ] Android Bluetooth HID fallback
- [ ] Fire TV ADB transport and iOS Wi-Fi drivers

The picker intentionally reports unavailable driver support instead of pretending that browser-side discovery or a demo action controls a real television.

## Security and platform rules

- Store only non-secret TV metadata in the current saved-device store.
- Never store pairing codes, access tokens, private keys or client certificates in local storage or logs.
- Native drivers must use Android Keystore / iOS Keychain for pairing secrets.
- Wi-Fi discovery and raw TCP/TLS must run in Capacitor native code; a WebView cannot provide general mDNS, SSDP, TCP or TLS socket access.
- Android NSD/SSDP discovery must request the appropriate network permissions and release multicast locks when discovery ends.
- Trust self-signed TV certificates only within the pairing flow and scope trust to that device.
- Bluetooth HID is Android-only; do not advertise generic iOS Bluetooth keyboard/mouse support.

## Adding a driver

1. Implement `TvDriver` and return a `RemoteClient` whose capabilities accurately describe the protocol.
2. Implement bounded discovery with cancellation and clean socket teardown.
3. Pair explicitly where the TV requires user approval; never bypass the TV's consent prompt.
4. Register the driver only on supported native platforms.
5. Add protocol tests with a local mock server and document hardware validation separately.
