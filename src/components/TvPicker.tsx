import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { BluetoothHidRemote } from '@pulsecast/capacitor-android-tv';
import { connectionManager } from '../lib/ConnectionManager';
import type { ConnectionSnapshot } from '../lib/ConnectionManager';
import type { TvDevice, TvProtocol, TvTransport } from '../drivers/types';

interface TvPickerProps {
  open: boolean;
  snapshot: ConnectionSnapshot;
  onClose: () => void;
  onDisconnect: () => void;
}

const protocols: Array<{ id: TvProtocol; name: string }> = [
  { id: 'android-tv', name: 'Android TV / Google TV' },
  { id: 'samsung', name: 'Samsung Tizen' },
  { id: 'lg-webos', name: 'LG webOS' },
  { id: 'roku', name: 'Roku' },
  { id: 'fire-tv', name: 'Amazon Fire TV' },
];

interface PairingState { device: TvDevice; sessionId: string; }

export function TvPicker({ open, snapshot, onClose, onDisconnect }: TvPickerProps) {
  const [devices, setDevices] = useState<TvDevice[]>([]);
  const [transport, setTransport] = useState<TvTransport>(Capacitor.getPlatform() === 'android' ? 'bluetooth' : 'wifi');
  const [busy, setBusy] = useState(false);
  const [host, setHost] = useState('');
  const [protocol, setProtocol] = useState<TvProtocol>('android-tv');
  const [error, setError] = useState('');
  const [pairing, setPairing] = useState<PairingState | null>(null);
  const [pin, setPin] = useState('');
  const [bluetoothMessage, setBluetoothMessage] = useState('');

  const [scanning, setScanning] = useState(false);
  const [found, setFound] = useState<Array<{ address: string; name: string; bonded: boolean }>>([]);

  const refresh = async () => {
    setBusy(true);
    setError('');
    try {
      setDevices(await connectionManager.discover(transport));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Discovery failed');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (open) {
      if (transport === 'bluetooth' && Capacitor.getPlatform() === 'android') {
        setBusy(true);
        setError('');
        void BluetoothHidRemote.start({ discoverable: false })
          .then(() => refresh())
          .catch((reason) => setError(reason instanceof Error ? reason.message : 'Bluetooth could not be enabled.'))
          .finally(() => setBusy(false));
      } else {
        void refresh();
      }
    } else {
      if (pairing) void connectionManager.cancelPairing(pairing.device, pairing.sessionId);
      setPairing(null);
      setPin('');
      setError('');
    }
  }, [open, transport]);

  useEffect(() => {
    if (!open || transport !== 'bluetooth' || Capacitor.getPlatform() !== 'android') return;
    const foundListener = BluetoothHidRemote.addListener('bluetoothDeviceFound', (item) => {
      if (!item.name) return;
      setFound((list) => [...list.filter((entry) => entry.address !== item.address), item]);
    });
    const finishedListener = BluetoothHidRemote.addListener('bluetoothScanFinished', () => setScanning(false));
    return () => {
      void foundListener.then((listener) => listener.remove());
      void finishedListener.then((listener) => listener.remove());
      void BluetoothHidRemote.stopScan();
      setScanning(false);
      setFound([]);
    };
  }, [open, transport]);

  if (!open) return null;

  const toggleScan = async () => {
    setError('');
    try {
      if (scanning) {
        await BluetoothHidRemote.stopScan();
        setScanning(false);
        return;
      }
      await BluetoothHidRemote.start({ discoverable: false });
      setFound([]);
      setScanning(true);
      await BluetoothHidRemote.startScan();
    } catch (reason) {
      setScanning(false);
      setError(reason instanceof Error ? reason.message : 'Bluetooth scan failed');
    }
  };

  const pairAndConnect = async (item: { address: string; name: string }) => {
    setBusy(true);
    setError('');
    setScanning(false);
    try {
      await BluetoothHidRemote.pair({ address: item.address });
      setFound((list) => list.filter((entry) => entry.address !== item.address));
      await refresh();
      await connect({ id: 'bluetooth:' + item.address, name: item.name, protocol: 'generic', transport: 'bluetooth', host: item.address });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Pairing failed');
    } finally {
      setBusy(false);
    }
  };

  const startBluetooth = async () => {
    setBusy(true);
    setError('');
    setBluetoothMessage('');
    try {
      const result = await BluetoothHidRemote.start();
      setBluetoothMessage(result.message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start Bluetooth HID mode');
    } finally {
      setBusy(false);
    }
  };

  const connect = async (device: TvDevice) => {
    setBusy(true);
    setError('');
    try {
      if (device.protocol === 'android-tv') {
        const paired = await connectionManager.isPaired(device);
        if (!paired) {
          const session = await connectionManager.beginPairing(device);
          setPairing({ device, sessionId: session.sessionId });
          setPin('');
          return;
        }
      }
      await connectionManager.connect(device);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not connect to this TV');
    } finally {
      setBusy(false);
    }
  };

  const completePairing = async () => {
    if (!pairing) return;
    const code = pin.trim().toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(code)) {
      setError('Enter the six-character hexadecimal code shown on your TV.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await connectionManager.completePairing(pairing.device, pairing.sessionId, code);
      const pairedDevice = pairing.device;
      setPairing(null);
      setPin('');
      await connectionManager.connect(pairedDevice);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Pairing or connection failed');
    } finally {
      setBusy(false);
    }
  };

  const connectManual = async () => {
    const address = host.trim();
    if (!address) {
      setError('Enter the TV IP address first.');
      return;
    }
    await connect({
      id: `${protocol}:${address}`,
      name: `${protocols.find((item) => item.id === protocol)?.name ?? 'TV'} (${address})`,
      protocol,
      transport: 'wifi',
      host: address,
    });
  };

  const drivers = connectionManager.getAvailableDrivers();

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section role="dialog" aria-modal="true" aria-labelledby="tv-picker-title" className="max-h-[88dvh] w-full max-w-[430px] overflow-y-auto rounded-2xl border border-light-outline-variant bg-light-surface dark:border-dark-outline-variant dark:bg-dark-surface">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-light-outline-variant bg-light-surface p-4 dark:border-dark-outline-variant dark:bg-dark-surface">
          <div>
            <h2 id="tv-picker-title" className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">Connect a device</h2>
            <p className="mt-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Bluetooth connects to Smart TVs or computers as a keyboard and mouse; Wi-Fi remains available for supported TVs.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full px-3 py-2 text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container">✕</button>
        </header>

        <div className="flex flex-col gap-4 p-4">
          {transport === 'bluetooth' && (
            <p className="rounded-lg border border-yellow-500/50 bg-yellow-500/10 p-3 text-body-sm text-yellow-700 dark:text-yellow-300">
              If the connection misbehaves or the mouse does not work properly, forget the pairing on both sides: remove this phone from the TV’s Bluetooth devices and remove the TV from the phone’s paired devices, then pair again.
            </p>
          )}
          {snapshot.device && (
            <div className="rounded-lg border border-light-outline-variant bg-light-surface-container p-3 dark:border-dark-outline-variant dark:bg-dark-surface-container">
              <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">Connected: {snapshot.device.name}</p>
              <button type="button" onClick={onDisconnect} className="mt-2 text-label-sm text-light-error dark:text-dark-error">Disconnect</button>
            </div>
          )}

          {!pairing && (
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-light-surface-container p-1 dark:bg-dark-surface-container" role="tablist" aria-label="Connection method">
              <button type="button" disabled={busy || Capacitor.getPlatform() !== 'android'} role="tab" aria-selected={transport === 'bluetooth'} onClick={() => { setDevices([]); setTransport('bluetooth'); }} className={`rounded-lg px-3 py-3 font-label text-label-md transition-colors ${transport === 'bluetooth' ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}`}>{Capacitor.getPlatform() === 'android' ? 'Bluetooth' : 'Bluetooth (Android only)'}</button>
              <button type="button" disabled={busy} role="tab" aria-selected={transport === 'wifi'} onClick={() => { setDevices([]); setTransport('wifi'); }} className={`rounded-lg px-3 py-3 font-label text-label-md transition-colors ${transport === 'wifi' ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}`}>Wi-Fi</button>
            </div>
          )}

          {pairing ? (
            <section className="flex flex-col gap-3 rounded-xl border border-light-primary/50 bg-light-surface-container p-4 dark:border-dark-primary/50 dark:bg-dark-surface-container">
              <div>
                <h3 className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Pair with {pairing.device.name}</h3>
                <p className="mt-1 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">A six-character code should now be visible on your TV. Enter that code below to securely pair this phone.</p>
              </div>
              <label className="flex flex-col gap-1 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                TV pairing code
                <input
                  autoFocus
                  value={pin}
                  onChange={(event) => setPin(event.target.value.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 6))}
                  placeholder="A1B2C3"
                  maxLength={6}
                  autoCapitalize="characters"
                  spellCheck={false}
                  className="rounded-md border border-light-outline-variant bg-light-surface px-3 py-3 text-center font-label text-title-sm tracking-[0.35em] text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface dark:text-dark-on-surface"
                />
              </label>
              <button type="button" disabled={busy || pin.length !== 6} onClick={() => void completePairing()} className="rounded-lg bg-light-primary px-4 py-3 font-label text-label-md text-light-on-primary disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary">{busy ? 'Pairing…' : 'Pair and connect'}</button>
              <button type="button" disabled={busy} onClick={() => { void connectionManager.cancelPairing(pairing.device, pairing.sessionId); setPairing(null); setPin(''); setError(''); }} className="rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-sm text-light-on-surface dark:border-dark-outline-variant dark:text-dark-on-surface">Cancel pairing</button>
            </section>
          ) : (
            <>
          {transport === 'bluetooth' && Capacitor.getPlatform() === 'android' && (
            <section className="flex flex-col gap-2 rounded-xl border border-light-primary/40 bg-light-surface-container p-3 dark:border-dark-primary/40 dark:bg-dark-surface-container">
              <div>
                <h3 className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Bluetooth HID (priority connection)</h3>
                <p className="mt-1 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Use this phone as a standard Bluetooth keyboard and mouse for a Smart TV or computer. For first-time pairing, make the phone discoverable and select it from the host device's Bluetooth settings.</p>
              </div>
              <button type="button" disabled={busy} onClick={() => void startBluetooth()} className="rounded-lg bg-light-primary px-4 py-3 font-label text-label-md text-light-on-primary disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary">{busy ? 'Please wait…' : 'Enable Bluetooth remote mode'}</button>
              <button type="button" disabled={busy} onClick={() => void refresh()} className="rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-sm text-light-on-surface disabled:opacity-50 dark:border-dark-outline-variant dark:text-dark-on-surface">Refresh paired Bluetooth devices</button>
              <button type="button" disabled={busy} onClick={() => void toggleScan()} className="rounded-lg border border-light-primary px-4 py-2 font-label text-label-sm text-light-primary disabled:opacity-50 dark:border-dark-primary dark:text-dark-primary">{scanning ? 'Stop scanning' : 'Scan for new devices'}</button>
              {scanning && <p role="status" className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Searching… keep the TV’s Bluetooth menu open so it can be found.</p>}
              {found.filter((item) => !item.bonded && !devices.some((device) => device.host === item.address)).map((item) => (
                <button key={item.address} type="button" disabled={busy} onClick={() => void pairAndConnect(item)} className="rounded-lg border border-light-outline-variant p-3 text-left disabled:opacity-50 dark:border-dark-outline-variant">
                  <span className="block font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{item.name}</span>
                  <span className="block text-body-sm text-light-on-surface-variant">{item.address} · tap to pair</span>
                </button>
              ))}
              {bluetoothMessage && <p role="status" className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{bluetoothMessage}</p>}
            </section>
          )}
          {snapshot.savedDevices.some((device) => device.transport === transport) && (
            <>
              <h3 className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Saved TVs</h3>
              {snapshot.savedDevices.filter((device) => device.transport === transport).map((device) => (
                <div key={device.id} className="flex items-center gap-2 rounded-lg border border-light-outline-variant p-3 dark:border-dark-outline-variant">
                  <button type="button" disabled={busy} onClick={() => void connect(device)} className="min-w-0 flex-1 text-left disabled:opacity-50">
                    <span className="block truncate font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{device.name}</span>
                    <span className="block text-body-sm text-light-on-surface-variant">{device.host ?? device.protocol}</span>
                  </button>
                  <button type="button" onClick={() => connectionManager.forget(device.id)} className="text-label-sm text-light-error dark:text-dark-error">Forget</button>
                </div>
              ))}
            </>
          )}

          <div className="flex items-center justify-between">
            <h3 className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{transport === 'bluetooth' ? 'Paired Bluetooth' : 'Nearby Wi-Fi TVs'}</h3>
            <button type="button" disabled={busy} onClick={() => void refresh()} className="rounded-md border border-light-outline-variant px-3 py-2 text-label-sm text-light-primary disabled:opacity-50 dark:border-dark-outline-variant dark:text-dark-primary">{busy ? 'Please wait…' : transport === 'bluetooth' ? 'Refresh' : 'Scan again'}</button>
          </div>
          {devices.length ? devices.map((device) => (
            <button key={device.id} type="button" disabled={busy} onClick={() => void connect(device)} className="rounded-lg border border-light-outline-variant p-3 text-left hover:bg-light-surface-container dark:border-dark-outline-variant dark:hover:bg-dark-surface-container">
              <span className="block font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{device.name}</span>
              <span className="block text-body-sm text-light-on-surface-variant">{device.protocol} · {device.transport}</span>
            </button>
          )) : (
            <p className="rounded-lg bg-light-surface-container p-3 text-body-sm text-light-on-surface-variant dark:bg-dark-surface-container">
              {busy ? (transport === 'bluetooth' ? 'Loading paired Bluetooth devices…' : 'Searching for TVs on your network…') : transport === 'bluetooth' ? 'No paired Bluetooth devices found. Pair your phone from the TV Bluetooth settings, then refresh this list.' : drivers.some((driver) => driver.transports.includes('wifi')) ? 'No compatible TV was found on this Wi-Fi network. Make sure the TV and phone are on the same network.' : 'Wi-Fi discovery is not available in this build yet.'}
            </p>
          )}



          {transport === 'wifi' && <div className="flex flex-col gap-2 border-t border-light-outline-variant pt-4 dark:border-dark-outline-variant">
            <h3 className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Add TV manually</h3>
            <label className="flex flex-col gap-1 text-label-sm text-light-on-surface-variant">
              TV brand / protocol
              <select value={protocol} onChange={(event) => setProtocol(event.target.value as TvProtocol)} className="rounded-md border border-light-outline-variant bg-light-surface-container p-3 text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface">
                {protocols.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-label-sm text-light-on-surface-variant">
              TV IP address
              <input value={host} onChange={(event) => setHost(event.target.value)} placeholder="192.168.1.100" inputMode="decimal" className="rounded-md border border-light-outline-variant bg-light-surface-container p-3 text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface" />
            </label>
            <button type="button" disabled={busy || !host.trim()} onClick={() => void connectManual()} className="rounded-lg bg-light-primary px-4 py-3 font-label text-label-md text-light-on-primary disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary">Connect</button>
          </div>}


            </>
          )}
          {error && <p role="alert" className="rounded-md bg-light-error-container p-3 text-body-sm text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container">{error}</p>}
        </div>
      </section>
    </div>
  );
}
