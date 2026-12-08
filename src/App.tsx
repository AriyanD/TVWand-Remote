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
      <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col gap-gutter-md bg-light-surface p-page-margin dark:bg-dark-surface" style={{
        paddingTop: 'max(12px, env(safe-area-inset-top))',
        paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
      }}>
        <header className="flex flex-col gap-gutter-sm">
          <StatusBar
            tvName={connection.device?.name ?? (connection.status === 'demo' ? 'Demo mode' : 'No TV connected')}
            connectionLabel={connection.message}
            connected={connection.status === 'connected'}
            onOpenSettings={() => setPickerOpen(true)}
          />
          <TopDock />
        </header>
        <div className="flex flex-1 items-center"><DPad /></div>
        <main className="flex flex-col gap-gutter-md"><MediaControls /><Padmouse /></main>
        <Keyboard />
      </div>
      <TvPicker
        open={pickerOpen}
        snapshot={connection}
        onClose={() => setPickerOpen(false)}
        onDemo={() => { connectionManager.enableDemoMode(); setPickerOpen(false); }}
        onDisconnect={() => { void connectionManager.disconnect(); }}
      />
    </>
  );
}

export default function App() {
  return <RemoteProvider><RemoteScreen /></RemoteProvider>;
}
