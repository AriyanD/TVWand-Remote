# TVWand Remote

<p align="center">
  <img src="public/app-icon.svg" alt="TVWand Remote icon" width="112" />
</p>

<h3 align="center">Turn your Android phone into a TV remote, touchpad, keyboard and motion-powered air mouse.</h3>

<p align="center">
  <a href="https://github.com/AriyanD/TVWand-Remote/releases/latest"><img src="https://img.shields.io/github/v/release/AriyanD/TVWand-Remote?display_name=tag&label=latest%20release" alt="Latest release" /></a>
  <a href="https://github.com/AriyanD/TVWand-Remote/actions/workflows/ci.yml"><img src="https://github.com/AriyanD/TVWand-Remote/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status" /></a>
  <a href="https://github.com/AriyanD/TVWand-Remote/actions/workflows/android-apk.yml"><img src="https://github.com/AriyanD/TVWand-Remote/actions/workflows/android-apk.yml/badge.svg?branch=main" alt="Android build status" /></a>
  <a href="https://github.com/AriyanD/TVWand-Remote/releases/latest/download/TVWand-Remote.apk"><img src="https://img.shields.io/badge/Android-Download%20APK-3DDC84?logo=android&logoColor=white" alt="Download Android APK" /></a>
</p>

TVWand Remote is an Android app for controlling compatible TVs from your phone. It combines familiar remote controls with two different connection methods:

- **Wi-Fi control** for Android TV / Google TV through Android TV Remote v2, plus basic Roku control through Roku ECP.
- **Bluetooth HID** that lets the phone act as a wireless keyboard and mouse for a TV or computer that accepts Bluetooth HID devices.

The app includes a touch trackpad, optional gyroscope-powered Motion mouse, on-screen keyboard, saved devices and connection recovery. Its protocol-aware interface only enables controls that the active connection reports as supported.

<p align="center">
  <a href="https://github.com/AriyanD/TVWand-Remote/releases/latest"><strong>Download the latest Android APK</strong></a>
  ·
  <a href="https://github.com/AriyanD/TVWand-Remote/releases"><strong>All releases</strong></a>
  ·
  <a href="docs/DRIVERS.md"><strong>Technical documentation</strong></a>
</p>

## App preview

<p align="center">
  <img src="docs/posters/poster-1-horizontal.webp" alt="TVWand Remote overview" width="100%">
</p>

<p align="center">
  <img src="docs/posters/poster-2-horizontal.webp" alt="TVWand Remote features and control modes" width="100%">
</p>

<p align="center">
  <img src="docs/posters/poster-3-horizontal.webp" alt="TVWand Remote additional features" width="100%">
</p>



## 💜 Support TVWand Remote

TVWand Remote is free and built in spare time. If it helps you control your TV and you would like to support further development:

<div align="center" dir="ltr">

<table width="100%">
<tr>
<td width="33%" align="center" valign="top">

<b dir="ltr">USDT · TRC-20</b><br><sub dir="ltr">TRON network</sub><br>&nbsp;<br>
<img src="docs/QR/Tron.jpg" width="220" height="220" alt="TRON donation QR"><br>&nbsp;<br>
<sub><sub>TA1Sy5jxd1EM6tMiuAV186ginYpVCdE6TP</sub></sub>

</td>
<td width="33%" align="center" valign="top">

<b dir="ltr">BNB · BEP-20</b><br><sub dir="ltr">BNB Smart Chain</sub><br>&nbsp;<br>
<img src="docs/QR/BNB.jpg" width="220" height="220" alt="BNB Smart Chain donation QR"><br>&nbsp;<br>
<sub><sub>0x8417CBbeafDB90Cd92105DEA44eEEb2434901b39</sub></sub>

</td>
<td width="33%" align="center" valign="top">

<b dir="ltr">Rial · CoffeeBede</b><br><sub dir="ltr">Donate in rials</sub><br>&nbsp;<br>
<a href="https://www.coffeebede.com/ariyand"><img src="docs/QR/coffeebede.png" width="220" height="220" alt="CoffeeBede donation QR"></a><br>&nbsp;<br>
<a href="https://www.coffeebede.com/ariyand"><b dir="ltr">☕ Buy me a coffee</b></a>

</td>
</tr>
</table>

<sub dir="ltr">⚠️ Always choose the matching network in your wallet; a transfer on the wrong network can be lost.</sub>

</div>

Support is entirely optional. Starring the repository, reporting bugs and sharing the app also help. 💜

## What you can do

- **Navigate your TV:** D-pad, OK, Back, Home, Menu and supported system shortcuts.
- **Use your phone as a touchpad:** move the TV pointer and click through Bluetooth HID.
- **Control the pointer with motion:** optionally steer the pointer by moving your phone, with calibration and controls for direction, sensitivity, smoothing and dead zones.
- **Type from your phone:** use the on-screen keyboard to enter text on supported connections.
- **Control playback and sound:** media, volume and channel commands where the TV protocol or HID host supports them.
- **Reconnect more easily:** save devices and optionally reconnect to the last-used TV when the app opens.
- **Use voice input where supported:** hold the microphone control to stream phone audio during a negotiated Android TV Remote v2 voice session.

## Connection methods and compatibility

The connection method matters: Wi-Fi Remote v2 and Bluetooth HID have different capabilities. They are not interchangeable, and no single protocol works with every television.

| TV / host | Connection | Implemented capabilities | Current status |
|---|---|---|---|
| Android TV / Google TV | Wi-Fi — Android TV Remote v2 | Discovery, secure PIN pairing, D-pad/navigation, volume, channels, media, text entry and negotiated voice input | Code implemented; physical-TV validation is still required. Pointer control is not available through this driver. |
| Roku | Wi-Fi — Roku ECP | Android SSDP discovery, basic key commands and text entry | Code implemented; physical-device and model validation are still required. No pointer or voice support is provided by this driver. |
| TVs that accept Bluetooth keyboards/mice | Bluetooth HID | Keyboard, navigation, supported consumer controls, relative mouse pointer and optional Motion mouse | Depends on the TV's Bluetooth HID compatibility and firmware; physical-device testing is still required. |
| Computers that accept Bluetooth keyboards/mice | Bluetooth HID | Standard keyboard and mouse input, including relative pointer movement | Depends on the host's Bluetooth HID support. |

### Important compatibility notes

- **Bluetooth HID requires Android 9 or later** and a phone whose Bluetooth stack exposes the HID Device profile. Pair the phone from the TV's Bluetooth settings; the app cannot silently pair devices or guarantee that every TV accepts a generic keyboard/mouse.
- **Samsung Tizen, LG webOS and Amazon Fire TV do not yet have dedicated Wi-Fi drivers** in this project. A TV may still accept the generic Bluetooth HID connection, but that is different from native platform integration.
- **The Android TV Remote v2 driver does not provide mouse-pointer control.** The app explains or disables controls that the active connection cannot support.
- **Voice input is only available when Android TV Remote v2 and the TV negotiate voice support.** Generic Bluetooth HID cannot carry microphone audio.
- Bluetooth HID text entry currently uses a US keyboard layout. See the driver guide for text-entry, pairing and troubleshooting details.

## Download and install

The current stable release is **v1.0.0**.

- [Download TVWand-Remote.apk](https://github.com/AriyanD/TVWand-Remote/releases/latest/download/TVWand-Remote.apk)
- [View release notes and older versions](https://github.com/AriyanD/TVWand-Remote/releases)

Download the APK on your Android phone and install it. Android may ask you to allow installation from the browser or file manager you used to download it. Only install releases from this repository.

The app's in-app update check reads the latest stable GitHub Release from this public repository and downloads its attached APK.

## Getting started

1. Install and open TVWand Remote on your Android phone.
2. Tap the connection/device area at the top of the remote.
3. Choose **Wi-Fi** for Android TV / Google TV or Roku, or **Bluetooth** for a TV/computer that accepts Bluetooth keyboard and mouse devices.
4. For Android TV Remote v2, approve pairing on the TV and enter the six-character code shown on its screen.
5. For Bluetooth HID, enable Bluetooth remote mode in the app, then open the TV's Bluetooth settings and pair with the phone.
6. Use the D-pad and keyboard for navigation and text. When the connected host supports a pointer, use the touchpad or enable Motion mouse.

For Wi-Fi discovery, the phone and TV normally need to be on the same local network. If multicast discovery is blocked, the app provides manual IP entry where supported.

## Motion mouse

Motion mouse turns the phone's gyroscope into relative pointer movement. It is optional and can be switched off at any time.

The motion settings include:
- Phone-holding orientation / aiming mode.
- Horizontal movement source selection.
- Axis swapping and direction inversion.
- Sensitivity, dead zone and smoothing controls.
- Calibration and live sensor diagnostics.

Motion mouse only sends pointer movement when the active connection supports a pointer. It does not add pointer support to Android TV Remote v2 or to a TV protocol that lacks mouse input.

## Build from source

### Requirements

- Node.js 20
- npm
- Android Studio and Android SDK for building/running the Android app
- A physical Android phone for Bluetooth HID and motion-sensor testing

### Setup

```bash
git clone https://github.com/AriyanD/TVWand-Remote.git
cd TVWand-Remote
npm ci
npm run build
```

Generate and synchronize the Android project (the generated `android/` directory is not committed):

```bash
npx cap add android
npx cap sync android
npx cap open android
```

You can then build and run the Android app from Android Studio. To rebuild the web layer after making changes, run `npm run build` and then `npx cap sync android`.

Useful npm scripts:

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and build the web application |
| `npm run cap:sync` | Build the web app and synchronize Capacitor platforms |
| `npm run cap:android` | Open the generated Android project |

## Architecture

TVWand Remote uses a transport-agnostic remote-control interface. The UI talks to a shared driver contract and connection manager; each protocol driver reports its own capabilities so unsupported buttons can be disabled instead of sending commands that the host cannot understand.

```text
src/
  components/   Remote UI, device picker, keyboard, touchpad and settings
  drivers/      Android TV Remote v2, Bluetooth HID and Roku drivers
  hooks/        React contexts and application hooks
  lib/          Connection manager, settings and motion-pointer engine
packages/
  capacitor-android-tv/
                Native Android discovery, Remote v2, voice and Bluetooth HID bridge
docs/
  DRIVERS.md    Protocol implementation, setup, security and troubleshooting
```

### Security design

- Android TV Remote v2 uses explicit PIN pairing, TLS and a pinned TV certificate for later connections.
- The Android TV client identity is kept in an app-private PKCS12 store; supported Android versions use Android Keystore to protect its encryption key.
- Bluetooth pairing is handled by Android's system Bluetooth flow. The app does not bypass system pairing or permission prompts.
- Saved-device storage is intended for non-secret TV metadata. Pairing codes, tokens and private keys should not be stored in app preferences or logs.
- Voice audio is streamed only during an active, user-held voice session and is not intended to be recorded or persisted by the app.

## Project status

The app and protocol integrations compile in CI, and the repository includes native protocol unit tests. **A successful build is not proof of compatibility with every TV.** Android TV Remote v2, Bluetooth HID and Roku ECP still need broader physical-device testing across manufacturers and firmware versions.

Planned / not yet implemented dedicated integrations include Samsung Tizen, LG webOS and Amazon Fire TV Wi-Fi control. See [docs/DRIVERS.md](docs/DRIVERS.md) for the detailed implementation checklist and known limitations.

## Contributing

Issues and focused pull requests are welcome. When reporting a connection problem, include (when possible):
- TV brand and exact model / model year.
- Android phone model and Android version.
- Connection method (Wi-Fi Remote v2, Roku ECP or Bluetooth HID).
- The step where the connection fails and any visible error message.

Do not include pairing codes, private keys, credentials or other secrets in an issue.

## Links

- [GitHub repository](https://github.com/AriyanD/TVWand-Remote)
- [Latest stable release](https://github.com/AriyanD/TVWand-Remote/releases/latest)
- [Latest APK download](https://github.com/AriyanD/TVWand-Remote/releases/latest/download/TVWand-Remote.apk)
- [Driver architecture and troubleshooting](docs/DRIVERS.md)
- [CI workflows](https://github.com/AriyanD/TVWand-Remote/actions)

---

<p align="center">Made for a better way to control your TV — with the phone already in your hand.</p>


## 💜 Support TVWand Remote

TVWand Remote is free and built in spare time. If it helps you control your TV and you would like to support further development:

<div align="center" dir="ltr">

<table width="100%">
<tr>
<td width="33%" align="center" valign="top">

<b dir="ltr">USDT · TRC-20</b><br><sub dir="ltr">TRON network</sub><br>&nbsp;<br>
<img src="docs/QR/Tron.jpg" width="220" height="220" alt="TRON donation QR"><br>&nbsp;<br>
<sub><sub>TA1Sy5jxd1EM6tMiuAV186ginYpVCdE6TP</sub></sub>

</td>
<td width="33%" align="center" valign="top">

<b dir="ltr">BNB · BEP-20</b><br><sub dir="ltr">BNB Smart Chain</sub><br>&nbsp;<br>
<img src="docs/QR/BNB.jpg" width="220" height="220" alt="BNB Smart Chain donation QR"><br>&nbsp;<br>
<sub><sub>0x8417CBbeafDB90Cd92105DEA44eEEb2434901b39</sub></sub>

</td>
<td width="33%" align="center" valign="top">

<b dir="ltr">Rial · CoffeeBede</b><br><sub dir="ltr">Donate in rials</sub><br>&nbsp;<br>
<a href="https://www.coffeebede.com/ariyand"><img src="docs/QR/coffeebede.png" width="220" height="220" alt="CoffeeBede donation QR"></a><br>&nbsp;<br>
<a href="https://www.coffeebede.com/ariyand"><b dir="ltr">☕ Buy me a coffee</b></a>

</td>
</tr>
</table>

<sub dir="ltr">⚠️ Always choose the matching network in your wallet; a transfer on the wrong network can be lost.</sub>

</div>

Support is entirely optional. Starring the repository, reporting bugs and sharing the app also help. 💜

