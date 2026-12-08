# PulseCast Remote

A React + TypeScript + Tailwind remote-control interface packaged with Capacitor.

## Run

```bash
npm install
npm run dev
npm run build
```

## Current status

The app now has a transport-agnostic driver contract, a connection manager, saved TV metadata, a TV picker and an explicit Demo mode. Demo mode only logs commands locally; it does not control a physical TV.

**Real TV protocols and native discovery are not yet enabled.** The next implementation stages are Android native discovery and Android TV Remote Protocol v2, followed by Samsung, LG and Roku drivers. The UI will not claim a TV is connected until a driver completes its connection handshake.

See [docs/DRIVERS.md](docs/DRIVERS.md) for the architecture, security requirements and implementation checklist.

## Structure

```
src/
  components/   Remote UI and TV picker
  drivers/      Protocol driver contracts and implementations
  hooks/        React contexts and hooks
  lib/          Remote API and connection manager
```
