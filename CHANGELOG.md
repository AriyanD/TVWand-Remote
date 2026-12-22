# Changelog

## [1.1.0] - Unreleased

### Added
- In-app Bluetooth device discovery for compatible Android phones and Bluetooth HID hosts.
- Android system pairing flow for devices found by the Bluetooth scanner.
- Hold to move mode for motion-pointer control.
- Precision assist for steadier aiming at small targets.
- Clearer connection-state feedback in the top connection control.

### Improved
- Bluetooth scan permissions and discovery handling across Android versions.
- Pairing and connection setup, including stopping discovery before connecting.
- Bluetooth pairing troubleshooting guidance, including when to remove and recreate a bond on both devices.

### Notes
- Bluetooth discovery and HID pairing still depend on Android Bluetooth-stack support and the TV's discoverability and HID compatibility.
- CI and APK builds passing do not replace testing on physical phones and TV models.
