package com.pulsecast.tvbridge;

import android.Manifest;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.IntentFilter;
import android.location.LocationManager;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothHidDevice;
import android.bluetooth.BluetoothHidDeviceAppSdpSettings;
import android.bluetooth.BluetoothProfile;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.Arrays;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;

@CapacitorPlugin(
    name = "BluetoothHidRemote",
    permissions = {
        @Permission(alias = "bluetooth", strings = {
            Manifest.permission.BLUETOOTH_CONNECT,
            Manifest.permission.BLUETOOTH_ADVERTISE
        }),
        // Android 12+ needs BLUETOOTH_SCAN to discover devices; Android 11 and older need location.
        @Permission(alias = "scan", strings = { Manifest.permission.BLUETOOTH_SCAN }),
        @Permission(alias = "location", strings = {
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
        })
    }
)
public class BluetoothHidPlugin extends Plugin {
    private static final String TAG = "PulseCastHID";
    private static final int REPORT_KEYBOARD = 1;
    private static final int REPORT_CONSUMER = 2;
    private static final int REPORT_MOUSE = 3;
    private static final int REPORT_SYSTEM = 4;
    private static final int REPORT_CONSUMER_BUTTONS = 5;
    /** Gap between a press and its release; some TVs drop reports that arrive back-to-back. */
    private static final long REPORT_GAP_MS = 12;
    private static final long CLICK_GAP_MS = 30;
    private static final long[] RECONNECT_DELAYS_MS = {1500, 3000, 6000, 10000, 15000};
    private static final int MAX_POINTER_DELTA = 2000;

    private static final byte[] REPORT_DESCRIPTOR = new byte[] {
        (byte)0x05,(byte)0x01,(byte)0x09,(byte)0x06,(byte)0xA1,(byte)0x01,
        (byte)0x85,(byte)0x01,(byte)0x05,(byte)0x07,(byte)0x19,(byte)0xE0,
        (byte)0x29,(byte)0xE7,(byte)0x15,(byte)0x00,(byte)0x25,(byte)0x01,
        (byte)0x75,(byte)0x01,(byte)0x95,(byte)0x08,(byte)0x81,(byte)0x02,
        (byte)0x95,(byte)0x01,(byte)0x75,(byte)0x08,(byte)0x81,(byte)0x01,
        (byte)0x95,(byte)0x06,(byte)0x75,(byte)0x08,(byte)0x15,(byte)0x00,
        (byte)0x25,(byte)0x65,(byte)0x05,(byte)0x07,(byte)0x19,(byte)0x00,
        (byte)0x29,(byte)0x65,(byte)0x81,(byte)0x00,(byte)0xC0,
        (byte)0x05,(byte)0x0C,(byte)0x09,(byte)0x01,(byte)0xA1,(byte)0x01,
        (byte)0x85,(byte)0x02,(byte)0x15,(byte)0x00,(byte)0x26,(byte)0xFF,(byte)0x0F,
        // Selector usages (AC Back/Home/Forward) use a 16-bit array report.
        (byte)0x19,(byte)0x00,(byte)0x2A,(byte)0xFF,(byte)0x0F,(byte)0x75,(byte)0x10,
        (byte)0x95,(byte)0x01,(byte)0x81,(byte)0x00,
        // OOC/OSC/RTC controls are variable one-bit fields, not a 16-bit selector array.
        // Bit order: Mute, Volume+, Volume-, Channel+, Channel-, Play/Pause, Rewind, Fast Forward, Voice, Menu.
        (byte)0x85,(byte)0x05,(byte)0x15,(byte)0x00,(byte)0x25,(byte)0x01,
        (byte)0x75,(byte)0x01,(byte)0x95,(byte)0x0A,
        (byte)0x09,(byte)0xE2,(byte)0x09,(byte)0xE9,(byte)0x09,(byte)0xEA,
        (byte)0x09,(byte)0x9C,(byte)0x09,(byte)0x9D,(byte)0x09,(byte)0xCD,
        (byte)0x09,(byte)0xB4,(byte)0x09,(byte)0xB3,(byte)0x09,(byte)0xCF,
        (byte)0x09,(byte)0x40,(byte)0x81,(byte)0x02,
        (byte)0x95,(byte)0x06,(byte)0x81,(byte)0x03,(byte)0xC0,
        // Standard three-button relative mouse: buttons, X, Y (no wheel/extended buttons).
        // Keeping this boot-compatible layout avoids TV hosts mis-parsing a 4-byte wheel report.
        (byte)0x05,(byte)0x01,(byte)0x09,(byte)0x02,(byte)0xA1,(byte)0x01,
        (byte)0x85,(byte)0x03,(byte)0x09,(byte)0x01,(byte)0xA1,(byte)0x00,
        (byte)0x05,(byte)0x09,(byte)0x19,(byte)0x01,(byte)0x29,(byte)0x03,
        (byte)0x15,(byte)0x00,(byte)0x25,(byte)0x01,(byte)0x95,(byte)0x03,
        (byte)0x75,(byte)0x01,(byte)0x81,(byte)0x02,(byte)0x95,(byte)0x01,
        (byte)0x75,(byte)0x05,(byte)0x81,(byte)0x03,(byte)0x05,(byte)0x01,
        (byte)0x09,(byte)0x30,(byte)0x09,(byte)0x31,(byte)0x15,(byte)0x81,
        (byte)0x25,(byte)0x7F,(byte)0x75,(byte)0x08,(byte)0x95,(byte)0x02,
        (byte)0x81,(byte)0x06,(byte)0xC0,(byte)0xC0,
        (byte)0x05,(byte)0x01,(byte)0x09,(byte)0x80,(byte)0xA1,(byte)0x01,
        (byte)0x85,(byte)0x04,(byte)0x09,(byte)0x81,(byte)0x15,(byte)0x00,
        (byte)0x25,(byte)0x01,(byte)0x75,(byte)0x01,(byte)0x95,(byte)0x01,
        (byte)0x81,(byte)0x02,(byte)0x75,(byte)0x07,(byte)0x95,(byte)0x01,(byte)0x81,(byte)0x03,(byte)0xC0
    };

    private interface SendTask { void run() throws Exception; }

    private BluetoothAdapter adapter;
    private volatile BluetoothHidDevice hid;
    private volatile BluetoothDevice connectedDevice;
    /** The host we should keep trying to reach until the user disconnects or the host unplugs us. */
    private volatile BluetoothDevice lastDevice;
    private volatile boolean appRegistered = false;
    private volatile boolean registering = false;
    private volatile boolean userDisconnected = false;
    private volatile int hostProtocol = BluetoothHidDevice.PROTOCOL_REPORT_MODE;
    private int reconnectAttempts = 0;
    private PluginCall pendingStartCall;
    private boolean pendingDiscoverable = true;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Executor callbackExecutor = command -> mainHandler.post(command);
    /** All HID reports go through one thread so presses, releases and pointer moves stay ordered. */
    private final ExecutorService sender = Executors.newSingleThreadExecutor();
    private final Runnable reconnectRunnable = this::attemptReconnect;

    private final BluetoothProfile.ServiceListener profileListener = new BluetoothProfile.ServiceListener() {
        @Override public void onServiceConnected(int profile, BluetoothProfile proxy) {
            if (profile != BluetoothProfile.HID_DEVICE) return;
            hid = (BluetoothHidDevice) proxy;
            registerHidApp();
        }
        @Override public void onServiceDisconnected(int profile) {
            if (profile == BluetoothProfile.HID_DEVICE) {
                hid = null;
                appRegistered = false;
                registering = false;
                connectedDevice = null;
                notifyListeners("bluetoothConnectionChanged", new JSObject()
                    .put("connected", false).put("state", "disconnected").put("reason", "profile_lost"));
            }
        }
    };

    private final BluetoothHidDevice.Callback hidCallback = new BluetoothHidDevice.Callback() {
        @Override public void onAppStatusChanged(BluetoothDevice pluggedDevice, boolean registered) {
            registering = false;
            appRegistered = registered;
            if (!registered) connectedDevice = null;
            try {
                BluetoothHidDevice proxy = hid;
                if (registered && pluggedDevice != null && proxy != null
                        && proxy.getConnectionState(pluggedDevice) == BluetoothProfile.STATE_CONNECTED) {
                    connectedDevice = pluggedDevice;
                    lastDevice = pluggedDevice;
                    RemoteConnectionService.start(getContext(), false);
                    emitConnection(pluggedDevice, BluetoothProfile.STATE_CONNECTED, false, false, null);
                }
            } catch (SecurityException ignored) { }
            notifyListeners("bluetoothReady", new JSObject().put("registered", registered));
            PluginCall pending = pendingStartCall;
            if (pending != null) {
                pendingStartCall = null;
                if (!registered) {
                    pending.reject("Android could not register the Bluetooth HID keyboard profile.", "HID_REGISTER_FAILED");
                } else {
                    finishStart(pending, pendingDiscoverable);
                }
            }
        }

        @Override public void onConnectionStateChanged(BluetoothDevice device, int state) {
            Log.i(TAG, "HID connection state " + stateName(state) + " for " + device.getAddress());
            if (state == BluetoothProfile.STATE_CONNECTED) {
                connectedDevice = device;
                lastDevice = device;
                RemoteConnectionService.start(getContext(), false);
                // Do not reset hostProtocol here: some hosts issue SET_PROTOCOL before this callback.
                // connectInternal()/attemptReconnect() initialize report mode before the handshake.
                reconnectAttempts = 0;
                mainHandler.removeCallbacks(reconnectRunnable);
                emitConnection(device, state, false, false, null);
            } else if (state == BluetoothProfile.STATE_DISCONNECTED) {
                if (device.equals(connectedDevice)) connectedDevice = null;
                boolean retry = shouldRetry(device);
                emitConnection(device, state, retry, false, null);
                if (retry) scheduleReconnect(device);
            } else {
                // CONNECTING / DISCONNECTING are transitional: report them, but never as "connected".
                emitConnection(device, state, false, false, null);
            }
        }

        @Override public void onGetReport(BluetoothDevice device, byte type, byte id, int bufferSize) {
            // The host asked for the current state of a report. Staying silent makes many TVs time out and drop the link.
            Log.i(TAG, "GET_REPORT type=" + type + " id=" + id);
            try {
                BluetoothHidDevice proxy = hid;
                if (proxy == null) return;
                byte[] data = idleReport(id);
                if (type == BluetoothHidDevice.REPORT_TYPE_INPUT && data != null) proxy.replyReport(device, type, id, data);
                else proxy.reportError(device, BluetoothHidDevice.ERROR_RSP_INVALID_RPT_ID);
            } catch (SecurityException ignored) { }
        }

        @Override public void onSetReport(BluetoothDevice device, byte type, byte id, byte[] data) {
            // Typically keyboard LEDs. Acknowledge so the host does not wait for a handshake.
            Log.i(TAG, "SET_REPORT type=" + type + " id=" + id);
            try {
                BluetoothHidDevice proxy = hid;
                if (proxy != null) proxy.reportError(device, BluetoothHidDevice.ERROR_RSP_SUCCESS);
            } catch (SecurityException ignored) { }
        }

        @Override public void onSetProtocol(BluetoothDevice device, byte protocol) {
            Log.i(TAG, "SET_PROTOCOL " + (protocol == BluetoothHidDevice.PROTOCOL_BOOT_MODE ? "BOOT" : "REPORT"));
            hostProtocol = protocol;
        }

        @Override public void onInterruptData(BluetoothDevice device, byte reportId, byte[] data) {
            // Output reports from the host (e.g. keyboard LEDs). Nothing to do.
        }

        @Override public void onVirtualCableUnplug(BluetoothDevice device) {
            // The TV removed the pairing. Do not fight it with reconnect attempts.
            Log.i(TAG, "Virtual cable unplug from " + device.getAddress());
            userDisconnected = true;
            if (device.equals(connectedDevice)) connectedDevice = null;
            lastDevice = null;
            mainHandler.removeCallbacks(reconnectRunnable);
            RemoteConnectionService.stop(getContext());
            emitConnection(device, BluetoothProfile.STATE_DISCONNECTED, false, false, "unplugged");
        }
    };

    private static String stateName(int state) {
        switch (state) {
            case BluetoothProfile.STATE_CONNECTED: return "connected";
            case BluetoothProfile.STATE_CONNECTING: return "connecting";
            case BluetoothProfile.STATE_DISCONNECTING: return "disconnecting";
            default: return "disconnected";
        }
    }

    /** Idle (all keys/buttons released) input report for a GET_REPORT reply, or null for an unknown id. */
    private static byte[] idleReport(int id) {
        switch (id) {
            case 0: return new byte[8];                 // boot keyboard
            case REPORT_KEYBOARD: return new byte[8];
            case REPORT_CONSUMER: return new byte[2];
            case REPORT_CONSUMER_BUTTONS: return new byte[2];
            case REPORT_MOUSE: return new byte[3];
            case REPORT_SYSTEM: return new byte[1];
            default: return null;
        }
    }

    private void emitConnection(BluetoothDevice device, int state, boolean reconnecting, boolean gaveUp, String reason) {
        JSObject event = new JSObject();
        event.put("connected", state == BluetoothProfile.STATE_CONNECTED);
        event.put("state", stateName(state));
        event.put("reconnecting", reconnecting);
        event.put("gaveUp", gaveUp);
        if (reason != null) event.put("reason", reason);
        if (device != null) {
            event.put("name", safeName(device));
            event.put("address", device.getAddress());
        }
        notifyListeners("bluetoothConnectionChanged", event);
    }

    private boolean shouldRetry(BluetoothDevice device) {
        BluetoothDevice target = lastDevice;
        return !userDisconnected && target != null && target.equals(device);
    }

    private void scheduleReconnect(BluetoothDevice device) {
        if (!shouldRetry(device)) return;
        if (reconnectAttempts >= RECONNECT_DELAYS_MS.length) {
            Log.w(TAG, "Giving up reconnecting to " + device.getAddress());
            emitConnection(device, BluetoothProfile.STATE_DISCONNECTED, false, true, "retries_exhausted");
            return;
        }
        long delay = RECONNECT_DELAYS_MS[reconnectAttempts++];
        mainHandler.removeCallbacks(reconnectRunnable);
        mainHandler.postDelayed(reconnectRunnable, delay);
    }

    private void attemptReconnect() {
        BluetoothDevice device = lastDevice;
        BluetoothHidDevice proxy = hid;
        if (userDisconnected || device == null || proxy == null || !appRegistered || connectedDevice != null) return;
        try {
            int state = proxy.getConnectionState(device);
            if (state == BluetoothProfile.STATE_CONNECTED) {
                connectedDevice = device;
                reconnectAttempts = 0;
                emitConnection(device, state, false, false, null);
            } else if (state == BluetoothProfile.STATE_DISCONNECTED) {
                Log.i(TAG, "Reconnect attempt " + reconnectAttempts + " to " + device.getAddress());
                hostProtocol = BluetoothHidDevice.PROTOCOL_REPORT_MODE;
                if (!proxy.connect(device)) scheduleReconnect(device);
            }
            // CONNECTING / DISCONNECTING: the state callback will drive the next step.
        } catch (SecurityException exception) {
            emitConnection(device, BluetoothProfile.STATE_DISCONNECTED, false, true, "permission_revoked");
        }
    }

    private String safeName(BluetoothDevice device) {
        try {
            String name = device.getName();
            return name == null || name.trim().isEmpty() ? "Bluetooth device" : name;
        } catch (SecurityException exception) { return "Bluetooth device"; }
    }

    private boolean supported() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            && getContext().getPackageManager().hasSystemFeature("android.hardware.bluetooth");
    }

    private BluetoothAdapter bluetoothAdapter() {
        if (adapter == null) adapter = BluetoothAdapter.getDefaultAdapter();
        return adapter;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject result = new JSObject();
        result.put("supported", supported());
        BluetoothAdapter current = bluetoothAdapter();
        result.put("enabled", current != null && current.isEnabled());
        result.put("registered", appRegistered);
        result.put("connected", connectedDevice != null);
        result.put("hidDeviceRoleAvailable", Build.VERSION.SDK_INT >= Build.VERSION_CODES.P);
        call.resolve(result);
    }

    /**
     * Opens the HID Device profile and registers the app. With {discoverable:false} it only makes sure the profile
     * is ready (used before reconnecting to an already-paired TV) and does not show the visibility prompt again.
     */
    @PluginMethod
    public void start(PluginCall call) {
        if (!supported()) {
            call.reject("This Android device does not support Bluetooth HID Device mode. Use Wi-Fi control instead.", "BLUETOOTH_HID_UNSUPPORTED");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !hasBluetoothPermissions()) {
            requestPermissionForAlias("bluetooth", call, "startPermissionCallback");
            return;
        }
        startInternal(call);
    }

    @PermissionCallback
    private void startPermissionCallback(PluginCall call) {
        if (!hasBluetoothPermissions()) {
            call.reject("Bluetooth Nearby Devices permission is required to enable Bluetooth remote mode.", "BLUETOOTH_PERMISSION_DENIED");
            return;
        }
        startInternal(call);
    }

    private boolean hasBluetoothPermissions() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        return getPermissionState("bluetooth") == com.getcapacitor.PermissionState.GRANTED;
    }

    @com.getcapacitor.annotation.ActivityCallback
    private void bluetoothEnableResult(PluginCall call, ActivityResult result) {
        BluetoothAdapter current = bluetoothAdapter();
        if (result.getResultCode() != Activity.RESULT_OK || current == null || !current.isEnabled()) {
            call.reject("Bluetooth was not enabled. Turn it on to connect to a Bluetooth device.", "BLUETOOTH_DISABLED");
            return;
        }
        startInternal(call);
    }

    private void startInternal(PluginCall call) {
        Boolean flag = call.getBoolean("discoverable", true);
        boolean discoverable = flag == null || flag;
        BluetoothAdapter current = bluetoothAdapter();
        if (current == null) {
            call.reject("This device does not have a Bluetooth adapter.", "BLUETOOTH_UNAVAILABLE");
            return;
        }
        if (!current.isEnabled()) {
            // Android requires explicit user approval; ACTION_REQUEST_ENABLE shows the system prompt.
            startActivityForResult(call, new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), "bluetoothEnableResult");
            return;
        }
        // Already running: do not wait for a callback that will never come.
        if (hid != null && appRegistered) {
            finishStart(call, discoverable);
            return;
        }
        PluginCall previous = pendingStartCall;
        if (previous != null && previous != call) previous.reject("Bluetooth start was superseded by a newer request.", "HID_START_SUPERSEDED");
        pendingStartCall = call;
        pendingDiscoverable = discoverable;
        mainHandler.postDelayed(() -> {
            if (pendingStartCall == call) {
                pendingStartCall = null;
                call.reject("Android did not make the Bluetooth HID Device profile ready. This phone may not expose HID Device mode.", "HID_PROFILE_TIMEOUT");
            }
        }, 12000);
        if (hid != null) {
            registerHidApp();
            return;
        }
        boolean requested = current.getProfileProxy(getContext(), profileListener, BluetoothProfile.HID_DEVICE);
        if (!requested) {
            pendingStartCall = null;
            call.reject("Android could not open the Bluetooth HID Device profile on this phone.", "HID_PROFILE_UNAVAILABLE");
        }
    }

    private void finishStart(PluginCall call, boolean discoverable) {
        if (!discoverable) {
            call.resolve(new JSObject().put("started", true).put("message", "Bluetooth remote mode is ready."));
            return;
        }
        try {
            Intent discoverableIntent = new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE);
            discoverableIntent.putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 300);
            // Capacitor Plugin.getActivity() exposes AppCompatActivity and would add an
            // unnecessary AppCompat compile dependency to this standalone plugin module.
            // The application context can launch the system visibility prompt with NEW_TASK.
            discoverableIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(discoverableIntent);
            call.resolve(new JSObject().put("started", true).put("message", "Approve Bluetooth visibility, then open the TV Bluetooth menu and pair with this phone."));
        } catch (Exception exception) {
            call.reject("Could not request Bluetooth visibility: " + exception.getMessage(), "BLUETOOTH_DISCOVERABLE_FAILED");
        }
    }

    private void registerHidApp() {
        BluetoothHidDevice proxy = hid;
        if (proxy == null || appRegistered || registering) return;
        registering = true;
        BluetoothHidDeviceAppSdpSettings sdp = new BluetoothHidDeviceAppSdpSettings(
            "PulseCast Remote", "TV keyboard and remote control", "PulseCast",
            BluetoothHidDevice.SUBCLASS1_COMBO, REPORT_DESCRIPTOR
        );
        try {
            boolean requested = proxy.registerApp(sdp, null, null, callbackExecutor, hidCallback);
            if (!requested) {
                registering = false;
                PluginCall pending = pendingStartCall;
                if (pending != null) {
                    pendingStartCall = null;
                    pending.reject("Android rejected Bluetooth HID registration.", "HID_REGISTER_FAILED");
                }
            }
        } catch (SecurityException exception) {
            registering = false;
            PluginCall pending = pendingStartCall;
            if (pending != null) {
                pendingStartCall = null;
                pending.reject("Bluetooth permission was revoked.", "BLUETOOTH_PERMISSION_DENIED", exception);
            }
            notifyListeners("bluetoothError", new JSObject().put("message", "Bluetooth permission was revoked."));
        }
    }
    @PluginMethod
    public void listPairedDevices(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !hasBluetoothPermissions()) {
            requestPermissionForAlias("bluetooth", call, "listPermissionCallback");
            return;
        }
        listPairedInternal(call);
    }

    @PermissionCallback
    private void listPermissionCallback(PluginCall call) {
        if (!hasBluetoothPermissions()) {
            call.reject("Bluetooth Nearby Devices permission is required.", "BLUETOOTH_PERMISSION_DENIED");
            return;
        }
        listPairedInternal(call);
    }

    private void listPairedInternal(PluginCall call) {
        BluetoothAdapter current = bluetoothAdapter();
        if (current == null || !current.isEnabled()) {
            call.reject("Bluetooth is turned off.", "BLUETOOTH_DISABLED");
            return;
        }
        JSArray devices = new JSArray();
        try {
            for (BluetoothDevice device : current.getBondedDevices()) {
                JSObject item = new JSObject();
                item.put("id", "bluetooth:" + device.getAddress());
                item.put("name", safeName(device));
                item.put("address", device.getAddress());
                item.put("bonded", device.getBondState() == BluetoothDevice.BOND_BONDED);
                devices.put(item);
            }
            call.resolve(new JSObject().put("devices", devices).put("registered", appRegistered));
        } catch (SecurityException exception) {
            call.reject("Android denied access to paired Bluetooth devices.", "BLUETOOTH_PERMISSION_DENIED", exception);
        }
    }

    // ---- Discovery and pairing ------------------------------------------------------------

    private static final long PAIR_TIMEOUT_MS = 45000;
    private boolean scanReceiverRegistered = false;
    private PluginCall pendingPairCall;
    private String pendingPairAddress;
    private final Runnable pairTimeout = () -> finishPair(false, "Pairing timed out.");

    private final BroadcastReceiver scanReceiver = new BroadcastReceiver() {
        @SuppressWarnings("deprecation")
        @Override public void onReceive(Context context, Intent intent) {
            String action = intent.getAction();
            if (BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(action)) {
                notifyListeners("bluetoothScanFinished", new JSObject());
                return;
            }
            BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
            if (device == null) return;
            try {
                if (BluetoothDevice.ACTION_FOUND.equals(action) || BluetoothDevice.ACTION_NAME_CHANGED.equals(action)) {
                    JSObject item = new JSObject();
                    String name = device.getName();
                    item.put("address", device.getAddress());
                    item.put("name", name == null ? "" : name);
                    item.put("bonded", device.getBondState() == BluetoothDevice.BOND_BONDED);
                    notifyListeners("bluetoothDeviceFound", item);
                } else if (BluetoothDevice.ACTION_BOND_STATE_CHANGED.equals(action)
                        && device.getAddress().equals(pendingPairAddress)) {
                    int state = intent.getIntExtra(BluetoothDevice.EXTRA_BOND_STATE, BluetoothDevice.BOND_NONE);
                    if (state == BluetoothDevice.BOND_BONDED) finishPair(true, null);
                    else if (state == BluetoothDevice.BOND_NONE) finishPair(false, "Pairing was cancelled or refused by the TV.");
                }
            } catch (SecurityException ignored) { }
        }
    };

    private void registerScanReceiver() {
        if (scanReceiverRegistered) return;
        IntentFilter filter = new IntentFilter(BluetoothDevice.ACTION_FOUND);
        filter.addAction(BluetoothDevice.ACTION_NAME_CHANGED);
        filter.addAction(BluetoothDevice.ACTION_BOND_STATE_CHANGED);
        filter.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
        // These are broadcast by the Bluetooth stack, which is outside this app.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getContext().registerReceiver(scanReceiver, filter, Context.RECEIVER_EXPORTED);
        } else {
            getContext().registerReceiver(scanReceiver, filter);
        }
        scanReceiverRegistered = true;
    }

    private boolean hasScanPermission() {
        String alias = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? "scan" : "location";
        return getPermissionState(alias) == com.getcapacitor.PermissionState.GRANTED;
    }

    private boolean locationEnabled() {
        LocationManager manager = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        return manager != null && (manager.isProviderEnabled(LocationManager.GPS_PROVIDER)
            || manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER));
    }

    @PluginMethod
    public void startScan(PluginCall call) {
        if (!hasScanPermission()) {
            String alias = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? "scan" : "location";
            requestPermissionForAlias(alias, call, "scanPermissionCallback");
            return;
        }
        scanInternal(call);
    }

    @PermissionCallback
    private void scanPermissionCallback(PluginCall call) {
        if (!hasScanPermission()) {
            call.reject("Permission to scan for Bluetooth devices was denied.", "BLUETOOTH_PERMISSION_DENIED");
            return;
        }
        scanInternal(call);
    }

    private void scanInternal(PluginCall call) {
        BluetoothAdapter current = bluetoothAdapter();
        if (current == null || !current.isEnabled()) {
            call.reject("Bluetooth is turned off.", "BLUETOOTH_DISABLED");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S && !locationEnabled()) {
            call.reject("Turn on Location: this Android version needs it to find Bluetooth devices.", "LOCATION_DISABLED");
            return;
        }
        try {
            registerScanReceiver();
            if (!current.isDiscovering() && !current.startDiscovery()) {
                call.reject("Android could not start the Bluetooth scan.", "BLUETOOTH_SCAN_FAILED");
                return;
            }
            call.resolve();
        } catch (SecurityException exception) {
            call.reject("Android denied the Bluetooth scan.", "BLUETOOTH_PERMISSION_DENIED", exception);
        }
    }

    private void cancelScan() {
        try {
            BluetoothAdapter current = bluetoothAdapter();
            if (current != null && current.isDiscovering()) current.cancelDiscovery();
        } catch (SecurityException ignored) { }
    }

    @PluginMethod
    public void stopScan(PluginCall call) {
        cancelScan();
        call.resolve();
    }

    /** Pairs with a discovered device; resolves once Android reports the bond. */
    @PluginMethod
    public void pair(PluginCall call) {
        String address = call.getString("address");
        if (address == null || !BluetoothAdapter.checkBluetoothAddress(address)) {
            call.reject("Choose a valid Bluetooth device.", "INVALID_BLUETOOTH_ADDRESS");
            return;
        }
        if (!hasBluetoothPermissions() || !hasScanPermission()) {
            call.reject("Scan for devices first and allow the Bluetooth permissions.", "BLUETOOTH_PERMISSION_DENIED");
            return;
        }
        try {
            cancelScan();
            BluetoothDevice device = bluetoothAdapter().getRemoteDevice(address);
            if (device.getBondState() == BluetoothDevice.BOND_BONDED) {
                call.resolve();
                return;
            }
            finishPair(false, "Superseded by a newer pairing request.");
            registerScanReceiver();
            pendingPairCall = call;
            pendingPairAddress = device.getAddress();
            mainHandler.postDelayed(pairTimeout, PAIR_TIMEOUT_MS);
            if (device.getBondState() != BluetoothDevice.BOND_BONDING && !device.createBond()) {
                finishPair(false, "Android could not start pairing. Pair from the TV Bluetooth menu instead.");
            }
        } catch (SecurityException exception) {
            call.reject("Android denied Bluetooth pairing.", "BLUETOOTH_PERMISSION_DENIED", exception);
        }
    }

    private void finishPair(boolean success, String message) {
        PluginCall call = pendingPairCall;
        pendingPairCall = null;
        pendingPairAddress = null;
        mainHandler.removeCallbacks(pairTimeout);
        if (call == null) return;
        if (success) call.resolve();
        else call.reject(message, "BLUETOOTH_PAIR_FAILED");
    }

    @PluginMethod
    public void connect(PluginCall call) {
        String address = call.getString("address");
        if (address == null || !BluetoothAdapter.checkBluetoothAddress(address)) {
            call.reject("Choose a valid paired Bluetooth device.", "INVALID_BLUETOOTH_ADDRESS");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !hasBluetoothPermissions()) {
            requestPermissionForAlias("bluetooth", call, "connectPermissionCallback");
            return;
        }
        connectInternal(call, address);
    }

    @PermissionCallback
    private void connectPermissionCallback(PluginCall call) {
        if (!hasBluetoothPermissions()) {
            call.reject("Bluetooth Nearby Devices permission is required.", "BLUETOOTH_PERMISSION_DENIED");
            return;
        }
        String address = call.getString("address");
        if (address == null) call.reject("Bluetooth address is missing.", "INVALID_BLUETOOTH_ADDRESS");
        else connectInternal(call, address);
    }

    private void connectInternal(PluginCall call, String address) {
        BluetoothHidDevice proxy = hid;
        if (proxy == null || !appRegistered) {
            call.reject("Start Bluetooth remote mode first and approve the visibility prompt.", "HID_NOT_READY");
            return;
        }
        try {
            BluetoothDevice device = bluetoothAdapter().getRemoteDevice(address);
            if (device.getBondState() != BluetoothDevice.BOND_BONDED) {
                call.reject("Pair the phone from the TV Bluetooth settings first.", "DEVICE_NOT_PAIRED");
                return;
            }
            cancelScan(); // discovery slows down or breaks a connection attempt
            // From here on we own this link: retry on drops until the user disconnects or the TV unpairs us.
            userDisconnected = false;
            lastDevice = device;
            reconnectAttempts = 0;
            mainHandler.removeCallbacks(reconnectRunnable);
            int state = proxy.getConnectionState(device);
            if (state == BluetoothProfile.STATE_CONNECTED) {
                connectedDevice = device;
                RemoteConnectionService.start(getContext(), false);
                call.resolve(new JSObject().put("connecting", false).put("connected", true));
                return;
            }
            if (state == BluetoothProfile.STATE_CONNECTING) {
                call.resolve(new JSObject().put("connecting", true).put("connected", false));
                return;
            }
            // Initialize before connecting; the TV may switch to BOOT mode during the handshake.
            hostProtocol = BluetoothHidDevice.PROTOCOL_REPORT_MODE;
            boolean accepted = proxy.connect(device);
            if (!accepted) {
                lastDevice = null;
                call.reject("The TV did not accept the Bluetooth HID connection request. Reconnect from the TV Bluetooth menu.", "HID_CONNECT_REJECTED");
                return;
            }
            call.resolve(new JSObject().put("connecting", true).put("connected", false));
        } catch (Exception exception) {
            call.reject("Could not connect to the paired TV over Bluetooth: " + exception.getMessage(), "HID_CONNECT_FAILED", exception);
        }
    }

    /** Runs a report-sending task on the ordered sender thread and settles the call from there. */
    private void runSend(PluginCall call, String code, String prefix, SendTask task) {
        try {
            sender.execute(() -> {
                try {
                    task.run();
                    call.resolve();
                } catch (Exception exception) {
                    call.reject(prefix + exception.getMessage(), code, exception);
                }
            });
        } catch (RejectedExecutionException exception) {
            call.reject(prefix + "the Bluetooth remote is shutting down.", code, exception);
        }
    }

    private boolean notConnected(PluginCall call) {
        if (connectedDevice == null || hid == null) {
            call.reject("Connect to a TV over Bluetooth first.", "HID_NOT_CONNECTED");
            return true;
        }
        return false;
    }

    @PluginMethod
    public void sendAction(PluginCall call) {
        if (notConnected(call)) return;
        String action = call.getString("action");
        if ("power".equals(action)) {
            runSend(call, "HID_SEND_FAILED", "Could not send the Bluetooth remote command: ", () -> sendSystemControl((byte) 0x01));
            return;
        }
        int consumer = consumerUsage(action);
        if (consumer != 0) {
            runSend(call, "HID_SEND_FAILED", "Could not send the Bluetooth remote command: ", () -> sendConsumer(consumer));
            return;
        }
        int key = keyboardUsage(action);
        if (key == 0) {
            call.reject("This command is not available through Bluetooth keyboard HID.", "HID_ACTION_UNSUPPORTED");
            return;
        }
        runSend(call, "HID_SEND_FAILED", "Could not send the Bluetooth remote command: ", () -> sendKeyboard(key, 0));
    }

    @PluginMethod
    public void sendKey(PluginCall call) {
        if (notConnected(call)) return;
        String key = call.getString("key");
        if (key == null || key.isEmpty()) {
            call.reject("A key is required.", "INVALID_KEY");
            return;
        }
        int usage = specialKeyboardUsage(key);
        if (usage == 0) usage = characterUsage(key);
        if (usage == 0) {
            call.reject("This character is not supported by the current Bluetooth keyboard layout.", "HID_KEY_UNSUPPORTED");
            return;
        }
        com.getcapacitor.JSObject modifiers = call.getObject("modifiers");
        int modifier = requiresShift(key) ? 0x02 : 0;
        if (modifiers != null) {
            if (modifiers.optBoolean("ctrl", false)) modifier |= 0x01;
            if (modifiers.optBoolean("alt", false)) modifier |= 0x04;
            if (modifiers.optBoolean("shift", false)) modifier |= 0x02;
        }
        final int finalUsage = usage;
        final int finalModifier = modifier;
        runSend(call, "HID_SEND_FAILED", "Could not send the Bluetooth keyboard key: ", () -> sendKeyboard(finalUsage, finalModifier));
    }

    @PluginMethod
    public void sendText(PluginCall call) {
        if (notConnected(call)) return;
        String value = call.getString("text", "");
        if (value.length() > 512) {
            call.reject("Bluetooth text input is limited to 512 characters per request.", "TEXT_TOO_LONG");
            return;
        }
        // Validate up front so unsupported text is rejected before anything is typed.
        for (int i = 0; i < value.length(); i++) {
            if (characterUsage(String.valueOf(value.charAt(i))) == 0) {
                call.reject("Text contains a character not supported by the US Bluetooth keyboard layout.", "HID_TEXT_FAILED");
                return;
            }
        }
        runSend(call, "HID_TEXT_FAILED", "", () -> {
            for (int i = 0; i < value.length(); i++) {
                String character = String.valueOf(value.charAt(i));
                sendKeyboard(characterUsage(character), requiresShift(character) ? 0x02 : 0);
            }
        });
    }

    /**
     * Sends one input report. Honors the protocol the host selected: in boot mode reports carry no report id
     * and only keyboard/mouse exist, so the mouse would be silently ignored if we kept using report ids.
     */
    /** Report-ID and payload layout required by the host's currently selected HID protocol. */
    static final class HidInputReport {
        final int reportId;
        final byte[] payload;
        HidInputReport(int reportId, byte[] payload) {
            this.reportId = reportId;
            this.payload = payload;
        }
    }

    static HidInputReport formatInputReport(int reportId, byte[] data, int protocol) {
        if (protocol != BluetoothHidDevice.PROTOCOL_BOOT_MODE) {
            return new HidInputReport(reportId, Arrays.copyOf(data, data.length));
        }
        if (reportId == REPORT_KEYBOARD) {
            return new HidInputReport(0, Arrays.copyOf(data, data.length));
        }
        if (reportId == REPORT_MOUSE) {
            // Boot mouse reports contain buttons + X + Y. The report-protocol wheel byte is not present.
            return new HidInputReport(0, Arrays.copyOf(data, 3));
        }
        throw new IllegalStateException("This TV selected Bluetooth boot mode, which only supports keyboard and mouse.");
    }

    private void sendInput(int reportId, byte[] data, String label) {
        BluetoothHidDevice proxy = hid;
        BluetoothDevice device = connectedDevice;
        if (proxy == null || device == null) throw new IllegalStateException("Bluetooth TV is not connected.");
        HidInputReport report = formatInputReport(reportId, data, hostProtocol);
        if (!proxy.sendReport(device, report.reportId, report.payload)) {
            throw new IllegalStateException("The TV rejected the " + label + " report.");
        }
    }

    private static void pause(long millis) throws InterruptedException {
        Thread.sleep(millis);
    }

    private void sendKeyboard(int usage, int modifier) throws InterruptedException {
        sendInput(REPORT_KEYBOARD, new byte[] {(byte) modifier, 0, (byte) usage, 0, 0, 0, 0, 0}, "keyboard");
        pause(REPORT_GAP_MS);
        sendInput(REPORT_KEYBOARD, new byte[8], "keyboard key release");
        pause(REPORT_GAP_MS);
    }

    private void sendSystemControl(byte usage) throws InterruptedException {
        sendInput(REPORT_SYSTEM, new byte[] {usage}, "system-control");
        pause(REPORT_GAP_MS);
        sendInput(REPORT_SYSTEM, new byte[] {0}, "system-control release");
    }

    static int consumerButtonBit(int usage) {
        switch (usage) {
            case 0x00E2: return 0; // Mute (OOC)
            case 0x00E9: return 1; // Volume Increment (RTC)
            case 0x00EA: return 2; // Volume Decrement (RTC)
            case 0x009C: return 3; // Channel Increment (OSC)
            case 0x009D: return 4; // Channel Decrement (OSC)
            case 0x00CD: return 5; // Play/Pause (OSC)
            case 0x00B4: return 6; // Rewind (OOC)
            case 0x00B3: return 7; // Fast Forward (OOC)
            case 0x00CF: return 8; // Voice Command (OSC)
            case 0x0040: return 9; // Menu (OOC)
            default: return -1;
        }
    }

    static int consumerReportId(int usage) {
        if (usage == 0x0223 || usage == 0x009A || (usage >= 0x0224 && usage <= 0x0225)) return REPORT_CONSUMER;
        return consumerButtonBit(usage) >= 0 ? REPORT_CONSUMER_BUTTONS : 0;
    }

    private void sendConsumer(int usage) throws InterruptedException {
        // Consumer selectors and momentary controls have different HID Usage Types and report shapes.
        if (usage == 0x009A || usage == 0x0223 || (usage >= 0x0224 && usage <= 0x0225)) {
            sendInput(REPORT_CONSUMER, new byte[] {(byte) usage, (byte) (usage >> 8)}, "consumer-navigation");
            pause(50);
            sendInput(REPORT_CONSUMER, new byte[2], "consumer-navigation release");
        } else {
            int bit = consumerButtonBit(usage);
            if (bit < 0) throw new IllegalArgumentException("Unsupported Consumer Control usage: " + usage);
            byte[] pressed = new byte[2];
            pressed[bit / 8] = (byte) (1 << (bit % 8));
            sendInput(REPORT_CONSUMER_BUTTONS, pressed, "consumer-control");
            pause(50);
            sendInput(REPORT_CONSUMER_BUTTONS, new byte[2], "consumer-control release");
        }
        pause(REPORT_GAP_MS);
    }

    @PluginMethod
    public void movePointer(PluginCall call) {
        if (notConnected(call)) return;
        int dx = Math.max(-MAX_POINTER_DELTA, Math.min(MAX_POINTER_DELTA, call.getInt("dx", 0)));
        int dy = Math.max(-MAX_POINTER_DELTA, Math.min(MAX_POINTER_DELTA, call.getInt("dy", 0)));
        runSend(call, "HID_POINTER_FAILED", "Could not move the Bluetooth pointer: ", () -> {
            // A mouse report only carries -127..127 per axis; split larger moves instead of dropping them.
            int remainingX = dx;
            int remainingY = dy;
            while (remainingX != 0 || remainingY != 0) {
                int stepX = Math.max(-127, Math.min(127, remainingX));
                int stepY = Math.max(-127, Math.min(127, remainingY));
                sendPointer(0, stepX, stepY);
                remainingX -= stepX;
                remainingY -= stepY;
            }
        });
    }

    @PluginMethod
    public void clickPointer(PluginCall call) {
        if (notConnected(call)) return;
        String button = call.getString("button", "left");
        int mask = "right".equals(button) ? 0x02 : 0x01;
        runSend(call, "HID_POINTER_FAILED", "Could not click with the Bluetooth pointer: ", () -> {
            sendPointer(mask, 0, 0);
            pause(CLICK_GAP_MS);
            sendPointer(0, 0, 0);
        });
    }

    private void sendPointer(int buttons, int dx, int dy) {
        sendInput(REPORT_MOUSE, new byte[] {(byte) buttons, (byte) dx, (byte) dy}, "mouse");
    }

    static int consumerUsage(String action) {
        if (action == null) return 0;
        switch (action) {
            case "back": return 0;            // Use keyboard Escape: more consistently interpreted as Back by Android TV hosts
            case "home": return 0x0223;       // Consumer AC Home maps to Android KEYCODE_HOME
            case "forward": return 0x0225;    // Consumer AC Forward
            case "menu": return 0x0040;       // Consumer Menu
            case "volume_up": return 0x00E9;
            case "volume_down": return 0x00EA;
            case "mute": return 0x00E2;
            case "channel_up": return 0x009C;
            case "channel_down": return 0x009D;
            case "voice": return 0x00CF;
            case "play_pause": return 0x00CD;
            case "rewind": return 0x00B4;
            case "fast_forward": return 0x00B3;
            default: return 0;
        }
    }

    static int keyboardUsage(String action) {
        if (action == null) return 0;
        switch (action) {
            case "back": return 0x29; // Keyboard Escape maps to Android TV Back more reliably than Consumer AC Back.
            case "up": return 0x52;
            case "down": return 0x51;
            case "left": return 0x50;
            case "right": return 0x4F;
            case "ok": return 0x28;
            case "escape": return 0x29;
            case "power": return 0x00;
            default: return 0;
        }
    }

    private int specialKeyboardUsage(String key) {
        if (key == null) return 0;
        switch (key) {
            case "Backspace": return 0x2A;
            case "Enter": return 0x28;
            case "Space": return 0x2C;
            case "Tab": return 0x2B;
            case "Escape": return 0x29;
            case "ArrowUp": return 0x52;
            case "ArrowDown": return 0x51;
            case "ArrowLeft": return 0x50;
            case "ArrowRight": return 0x4F;
            default: return 0;
        }
    }

    private int characterUsage(String value) {
        if (value == null || value.length() != 1) return 0;
        char c = value.charAt(0);
        if (c >= 'a' && c <= 'z') return 0x04 + c - 'a';
        if (c >= 'A' && c <= 'Z') return 0x04 + c - 'A';
        if (c >= '1' && c <= '9') return 0x1E + c - '1';
        if (c == '0') return 0x27;
        switch (c) {
            case ' ': return 0x2C;
            case '\n': case '\r': return 0x28;
            case '\b': return 0x2A;
            case '-': case '_': return 0x2D;
            case '=': case '+': return 0x2E;
            case '[': case '{': return 0x2F;
            case ']': case '}': return 0x30;
            case '\\': case '|': return 0x31;
            case ';': case ':': return 0x33;
            case '\'': case '"': return 0x34;
            case '`': case '~': return 0x35;
            case ',': case '<': return 0x36;
            case '.': case '>': return 0x37;
            case '/': case '?': return 0x38;
            case '!': return 0x1E;
            case '@': return 0x1F;
            case '#': return 0x20;
            case '$': return 0x21;
            case '%': return 0x22;
            case '^': return 0x23;
            case '&': return 0x24;
            case '*': return 0x25;
            case '(': return 0x26;
            case ')': return 0x27;
            default: return 0;
        }
    }

    private boolean requiresShift(String value) {
        if (value == null || value.isEmpty()) return false;
        char c = value.charAt(0);
        return (c >= 'A' && c <= 'Z') || "!@#$%^&*()_+{}|:\"~<>?".indexOf(c) >= 0;
    }
    @PluginMethod
    public void disconnect(PluginCall call) {
        userDisconnected = true;
        mainHandler.removeCallbacks(reconnectRunnable);
        BluetoothHidDevice proxy = hid;
        BluetoothDevice device = connectedDevice;
        if (proxy != null && device != null) {
            try { proxy.disconnect(device); } catch (SecurityException ignored) { }
        }
        connectedDevice = null;
        lastDevice = null;
        RemoteConnectionService.stop(getContext());
        call.resolve();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        RemoteConnectionService.setInteractive(true);
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        RemoteConnectionService.setInteractive(false);
    }

    @Override
    protected void handleOnDestroy() {
        cancelScan();
        if (scanReceiverRegistered) {
            getContext().unregisterReceiver(scanReceiver);
            scanReceiverRegistered = false;
        }
        if (!RemoteConnectionService.isKeepingConnection()) {
            userDisconnected = true;
            mainHandler.removeCallbacksAndMessages(null);
            sender.shutdownNow();
            BluetoothHidDevice proxy = hid;
            if (proxy != null) {
                try {
                    BluetoothDevice device = connectedDevice;
                    if (device != null) proxy.disconnect(device);
                    if (appRegistered) proxy.unregisterApp();
                    bluetoothAdapter().closeProfileProxy(BluetoothProfile.HID_DEVICE, proxy);
                } catch (Exception ignored) { }
            }
            hid = null;
            appRegistered = false;
            connectedDevice = null;
        }
        super.handleOnDestroy();
    }
}
