# TVWand Remote

A React + TypeScript + Tailwind remote-control interface packaged with Capacitor.

## Run

```bash
npm install
npm run dev
npm run build
```

## Current status

The app has a transport-agnostic driver contract, a connection manager, saved TV metadata, a TV picker and an explicit Demo mode. Demo mode only logs commands locally; it does not control a physical TV.

Android TV / Google TV now has a native Android TV Remote v2 implementation: mDNS discovery, secure PIN pairing, a persistent client certificate, TLS command connection and basic key, volume, channel, media and text controls. **The code path is implemented, but it still needs validation against a physical Android TV / Google TV.** The current Remote v2 driver does not expose mouse-pointer or voice control; those controls are dimmed and show an explanation with the D-pad or physical TV microphone as the supported alternative. Android now also includes initial Roku ECP discovery and basic key/text commands. Roku support still requires physical-device validation.

To generate and sync the Android platform:

```bash
npx cap add android
npx cap sync android
```

See [docs/DRIVERS.md](docs/DRIVERS.md) for platform setup, protocol status and security requirements.

## Releases and in-app updates

Stable releases are published on GitHub:

- Latest release: https://github.com/AriyanD/TVWand-Remote/releases/latest
- Latest Android APK: https://github.com/AriyanD/TVWand-Remote/releases/latest/download/TVWand-Remote.apk
- In-app update feed: https://api.github.com/repos/AriyanD/TVWand-Remote/releases/latest

The in-app updater reads the latest stable release from this repository and downloads the APK attached to it. The repository must be public for anonymous in-app update checks to work.

## Structure

```
src/
  components/   Remote UI and TV picker
  drivers/      Protocol driver contracts and implementations
  hooks/        React contexts and hooks
  lib/          Remote API and connection manager
packages/
  capacitor-android-tv/  Android NSD discovery and Remote v2 plugin
```
