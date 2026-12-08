# PulseCast Remote

A React + TypeScript + Tailwind remote-control interface packaged with Capacitor.

## Run

```bash
npm install
npm run dev
npm run build
```

## Current status

The app has a transport-agnostic driver contract, a connection manager, saved TV metadata, a TV picker and an explicit Demo mode. Demo mode only logs commands locally; it does not control a physical TV.

Android native mDNS discovery for Android TV / Google TV is now included through a local Capacitor plugin. **Secure pairing and actual remote-control commands are still being implemented**, so discovering a TV does not yet mean it can be controlled.

To generate and sync the Android platform:

```bash
npx cap add android
npx cap sync android
```

See [docs/DRIVERS.md](docs/DRIVERS.md) for platform setup, protocol status and security requirements.

## Structure

```
src/
  components/   Remote UI and TV picker
  drivers/      Protocol driver contracts and implementations
  hooks/        React contexts and hooks
  lib/          Remote API and connection manager
packages/
  capacitor-android-tv/  Android NSD discovery plugin
```
