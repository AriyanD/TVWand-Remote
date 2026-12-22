import { useCallback, useState } from 'react';
import { DPad } from './components/DPad';
import { Keyboard } from './components/Keyboard';
import { MediaControls } from './components/MediaControls';
import { Padmouse } from './components/Padmouse';
import { StatusBar } from './components/StatusBar';
import { TopDock } from './components/TopDock';
import { TvPicker } from './components/TvPicker';
import { AppSettingsDialog } from './components/AppSettingsDialog';
import { RemoteProvider, useAppSettings, useConnection } from './hooks/RemoteContext';
import { connectionManager } from './lib/ConnectionManager';
import './drivers/register';
 
function RemoteScreen() {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [keyboardExpanded, setKeyboardExpanded] = useState(false);
  const connection = useConnection();
  const { settings, updateSettings } = useAppSettings();
  const compactKeyboard = settings.compactKeyboardWhenIdle && !keyboardExpanded;
  const handleSettingsChange = useCallback((patch: Partial<typeof settings>) => {
    updateSettings(patch);
    if (patch.compactKeyboardWhenIdle === true) setKeyboardExpanded(false);
  }, [updateSettings]);

  return (
    <>
      <div
        className={`remote-screen mx-auto flex h-[100dvh] max-h-[100dvh] w-full max-w-[430px] flex-col gap-2 overflow-hidden bg-light-surface px-page-margin dark:bg-dark-surface ${compactKeyboard ? 'keyboard-compact' : 'keyboard-expanded'}`}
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
            linkState={connection.status === 'connecting' ? 'connecting' : connection.device ? 'connected' : 'disconnected'}
            onOpenConnection={() => setPickerOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
          <TopDock />
        </header>

        <div className="shrink-0">
          <DPad compact={compactKeyboard} />
        </div>

        <div className="shrink-0">
          <MediaControls />
        </div>

        <div className="trackpad-region flex min-h-0 flex-1 overflow-hidden">
          <div className="trackpad-frame min-h-0 w-full flex-1">
            <Padmouse onUse={() => { if (settings.compactKeyboardWhenIdle) setKeyboardExpanded(false); }} />
          </div>
        </div>

        <Keyboard
          compactWhenIdle={settings.compactKeyboardWhenIdle}
          expanded={keyboardExpanded}
          onActivate={() => { if (settings.compactKeyboardWhenIdle) setKeyboardExpanded(true); }}
        />
      </div>

      <AppSettingsDialog
        open={settingsOpen}
        settings={settings}
        onChange={handleSettingsChange}
        onClose={() => setSettingsOpen(false)}
      />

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
