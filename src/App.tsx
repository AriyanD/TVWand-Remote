import { DPad } from './components/DPad';
import { Keyboard } from './components/Keyboard';
import { MediaControls } from './components/MediaControls';
import { Padmouse } from './components/Padmouse';
import { StatusBar } from './components/StatusBar';
import { TopDock } from './components/TopDock';
import { RemoteProvider } from './hooks/RemoteContext';

export default function App() {
  return (
    <RemoteProvider>
      <div
        className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col gap-gutter-md bg-light-surface p-page-margin dark:bg-dark-surface"
        style={{
          paddingTop: 'max(12px, env(safe-area-inset-top))',
          paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
        }}
      >
        <header className="flex flex-col gap-gutter-sm">
          <StatusBar />
          <TopDock />
        </header>

        {/* The spare vertical space is used by the D-pad */}
        <div className="flex flex-1 items-center">
          <DPad />
        </div>

        <main className="flex flex-col gap-gutter-md">
          <MediaControls />
          <Padmouse />
        </main>

        <Keyboard />
      </div>
    </RemoteProvider>
  );
}
