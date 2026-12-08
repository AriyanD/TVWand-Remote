# PulseCast Remote

TV remote UI (trackpad "Padmouse", keyboard, D-pad, media keys) ported from a Google Stitch
export to **React + TypeScript + Tailwind**, packaged for mobile with **Capacitor**.

> Status: UI only. Nothing is sent to a TV yet — all actions go through a mock client.

## Run

```bash
npm install
npm run dev          # browser preview (open it on your phone via the LAN URL too)
npm run build
```

## Build the mobile app

```bash
npx cap add android      # and/or: npx cap add ios
npm run cap:sync         # build + copy to the native project
npm run cap:android      # opens Android Studio
```

## Structure

```
src/
  App.tsx                    page layout
  components/
    StatusBar.tsx            TV name + connection state
    TopDock.tsx              Back / Forward / Home / Paste Clipboard
    DPad.tsx                 NEW: arrows + OK, Menu, Input, Voice, CH+/CH-
    MediaControls.tsx        Power, Vol-, Mute, Vol+, Rewind, Play/Pause, FF
    Padmouse.tsx             dot-grid touchpad (drag = move, tap = left click)
    Keyboard.tsx             EN / FA layouts, Shift, Ctrl, symbols, hold-to-repeat Backspace
    IconButton.tsx, Icon.tsx shared button primitives
  hooks/
    RemoteContext.tsx        provides actions + the toast text shown on the Padmouse
    useHoldRepeat.ts         press-and-hold repeat (volume, arrows, backspace)
  lib/
    remote.ts                RemoteClient interface  <-- implement this for the real TV protocol
    layouts.ts               keyboard layouts (add more languages here)
tailwind.config.ts           design tokens exported from Stitch
```

## Connecting a real TV later

Implement `RemoteClient` (`src/lib/remote.ts`) for your protocol (Android TV, Samsung, LG, Roku…)
and pass it to `<RemoteProvider client={myClient}>` in `App.tsx`. No UI code needs to change.

## Notes

- Dark mode is the default (`class="dark"` on `<html>` in `index.html`); light tokens are included.
- `material-symbols` ships the full icon font (~3.4 MB). Before release, subset it to the icons you use.
- Paste Clipboard uses `navigator.clipboard.readText()`; on Android you may later want `@capacitor/clipboard`.
