import { useState } from 'react';
import { DPad } from './components/DPad';
import { Keyboard } from './components/Keyboard';
import { MediaControls } from './components/MediaControls';
import { Padmouse } from './components/Padmouse';
import { StatusBar } from './components/StatusBar';
import { TopDock } from './components/TopDock';
import { TvPicker } from './components/TvPicker';
import { RemoteProvider, useConnection } from './hooks/RemoteContext';
import { connectionManager } from './lib/ConnectionManager';
import './drivers/register';
 
function RemoteScreen() {
  const [pickerOpen, setPickerOpen] = useState(false);
  const connection = useConnection();

  return (
    <>
      <div
        className="remote-screen mx-auto flex h-[100dvh] max-h-[100dvh] w-full max-w-[430px] flex-col gap-2 overflow-hidden bg-light-surface px-page-margin dark:bg-dark-surface"
        style={{
          paddingTop: 'max(8px, env(safe-area-inset-top))',
          paddingBottom: 'max(8px, env(safe-area-inset-bottom))',
        }}
      >
        <header className="flex shrink-0 flex-col gap-1">
          <StatusBar
            tvName={connection.device?.name ?? 'No device connected'}
            connectionLabel={connection.message}
            connected={connection.status === 'connected'}
            onOpenSettings={() => setPickerOpen(true)}
          />
          <TopDock />
        </header>

        <div className="shrink-0">
          <DPad />
        </div>

        <div className="shrink-0">
          <MediaControls />
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
          <div className="trackpad-frame h-full max-h-full aspect-video w-auto max-w-full">
            <Padmouse />
          </div>
        </div>

        <Keyboard />
      </div>

      <TvPicker
        open={pickerOpen}
        snapshot={connection}
        onClose={() => setPickerOpen(false)}
        onDisconnect={() => { void connectionManager.disconnect(); }}
      />
    </>
  );
}

export default function App() {
  return <RemoteProvider><RemoteScreen /></RemoteProvider>;
}
