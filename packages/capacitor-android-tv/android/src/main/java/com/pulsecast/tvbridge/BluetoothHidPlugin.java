package com.pulsecast.tvbridge;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothHidDevice;
import android.bluetooth.BluetoothHidDeviceAppSdpSettings;
import android.bluetooth.BluetoothProfile;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.concurrent.Executor;

@CapacitorPlugin(
    name = "BluetoothHidRemote",
    permissions = {
        @Permission(alias = "bluetooth", strings = {
            Manifest.permission.BLUETOOTH_CONNECT,
            Manifest.permission.BLUETOOTH_ADVERTISE
        })
    }
)
public class BluetoothHidPlugin extends Plugin {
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
        (byte)0x19,(byte)0x00,(byte)0x2A,(byte)0xFF,(byte)0x0F,(byte)0x75,(byte)0x10,
        (byte)0x95,(byte)0x01,(byte)0x81,(byte)0x00,(byte)0xC0,
        (byte)0x05,(byte)0x01,(byte)0x09,(byte)0x02,(byte)0xA1,(byte)0x01,
        (byte)0x85,(byte)0x03,(byte)0x09,(byte)0x01,(byte)0xA1,(byte)0x00,
        (byte)0x05,(byte)0x09,(byte)0x19,(byte)0x01,(byte)0x29,(byte)0x05,
        (byte)0x15,(byte)0x00,(byte)0x25,(byte)0x01,(byte)0x95,(byte)0x05,
        (byte)0x75,(byte)0x01,(byte)0x81,(byte)0x02,(byte)0x95,(byte)0x01,
        (byte)0x75,(byte)0x03,(byte)0x81,(byte)0x03,(byte)0x05,(byte)0x01,
        (byte)0x09,(byte)0x30,(byte)0x09,(byte)0x31,(byte)0x09,(byte)0x38,
        (byte)0x15,(byte)0x81,(byte)0x25,(byte)0x7F,(byte)0x75,(byte)0x08,
        (byte)0x95,(byte)0x03,(byte)0x81,(byte)0x06,(byte)0xC0,(byte)0xC0,
        (byte)0x05,(byte)0x01,(byte)0x09,(byte)0x80,(byte)0xA1,(byte)0x01,
        (byte)0x85,(byte)0x04,(byte)0x09,(byte)0x81,(byte)0x15,(byte)0x00,
        (byte)0x25,(byte)0x01,(byte)0x75,(byte)0x01,(byte)0x95,(byte)0x01,
        (byte)0x81,(byte)0x02,(byte)0xC0
    };

    private BluetoothAdapter adapter;
    private BluetoothHidDevice hid;
    private BluetoothDevice connectedDevice;
    private boolean appRegistered = false;
    private PluginCall pendingStartCall;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Executor callbackExecutor = command -> mainHandler.post(command);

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
                connectedDevice = null;
                notifyListeners("bluetoothConnectionChanged", new JSObject().put("connected", false));
            }
        }
    };

    private final BluetoothHidDevice.Callback hidCallback = new BluetoothHidDevice.Callback() {
        @Override public void onAppStatusChanged(BluetoothDevice pluggedDevice, boolean registered) {
            appRegistered = registered;
            JSObject event = new JSObject();
            event.put("registered", registered);
            notifyListeners("bluetoothReady", event);
            PluginCall pending = pendingStartCall;
            if (pending != null) {
                pendingStartCall = null;
                if (!registered) {
                    pending.reject("Android could not register the Bluetooth HID keyboard profile.", "HID_REGISTER_FAILED");
                } else {
                    try {
                        Intent discoverable = new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE);
                        discoverable.putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 300);
                        discoverable.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        getContext().startActivity(discoverable);
                        pending.resolve(new JSObject().put("started", true).put("message", "Approve Bluetooth visibility, then open the TV Bluetooth menu and pair with this phone."));
                    } catch (Exception exception) {
                        pending.reject("Could not request Bluetooth visibility: " + exception.getMessage(), "BLUETOOTH_DISCOVERABLE_FAILED");
                    }
                }
            }
        }
        @Override public void onConnectionStateChanged(BluetoothDevice device, int state) {
            if (state == BluetoothProfile.STATE_CONNECTED) connectedDevice = device;
            else if (device.equals(connectedDevice) && state == BluetoothProfile.STATE_DISCONNECTED) connectedDevice = null;
            JSObject event = new JSObject();
            event.put("connected", state == BluetoothProfile.STATE_CONNECTED);
            event.put("name", safeName(device));
            event.put("address", device.getAddress());
            notifyListeners("bluetoothConnectionChanged", event);
        }
    };

    private String safeName(BluetoothDevice device) {
        try {
            String name = device.getName();
            return name == null || name.trim().isEmpty() ? "Bluetooth TV" : name;
        } catch (SecurityException exception) { return "Bluetooth TV"; }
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

    private void startInternal(PluginCall call) {
        BluetoothAdapter current = bluetoothAdapter();
        if (current == null || !current.isEnabled()) {
            call.reject("Turn on Bluetooth in Android settings, then try again.", "BLUETOOTH_DISABLED");
            return;
        }
        pendingStartCall = call;
        mainHandler.postDelayed(() -> {
            if (pendingStartCall == call) {
                pendingStartCall = null;
                call.reject("Android did not make the Bluetooth HID Device profile ready. This phone may not expose HID Device mode.", "HID_PROFILE_TIMEOUT");
            }
        }, 12000);
        boolean requested = current.getProfileProxy(getContext(), profileListener, BluetoothProfile.HID_DEVICE);
        if (!requested) {
            pendingStartCall = null;
            call.reject("Android could not open the Bluetooth HID Device profile on this phone.", "HID_PROFILE_UNAVAILABLE");
            return;
        }
        if (hid != null) registerHidApp();
    }

    private void registerHidApp() {
        if (hid == null || appRegistered) return;
        BluetoothHidDeviceAppSdpSettings sdp = new BluetoothHidDeviceAppSdpSettings(
            "PulseCast Remote", "TV keyboard and remote control", "PulseCast",
            BluetoothHidDevice.SUBCLASS1_COMBO, REPORT_DESCRIPTOR
        );
        try {
            boolean requested = hid.registerApp(sdp, null, null, callbackExecutor, hidCallback);
            if (!requested && pendingStartCall != null) {
                PluginCall pending = pendingStartCall;
                pendingStartCall = null;
                pending.reject("Android rejected Bluetooth HID registration.", "HID_REGISTER_FAILED");
            }
        } catch (SecurityException exception) {
            if (pendingStartCall != null) {
                PluginCall pending = pendingStartCall;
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
        if (hid == null || !appRegistered) {
            call.reject("Start Bluetooth remote mode first and approve the visibility prompt.", "HID_NOT_READY");
            return;
        }
        try {
            BluetoothDevice device = bluetoothAdapter().getRemoteDevice(address);
            if (device.getBondState() != BluetoothDevice.BOND_BONDED) {
                call.reject("Pair the phone from the TV Bluetooth settings first.", "DEVICE_NOT_PAIRED");
                return;
            }
            if (hid.getConnectionState(device) == BluetoothProfile.STATE_CONNECTED) {
                connectedDevice = device;
                call.resolve(new JSObject().put("connecting", false).put("connected", true));
                return;
            }
            boolean accepted = hid.connect(device);
            if (!accepted) {
                call.reject("The TV did not accept the Bluetooth HID connection request. Reconnect from the TV Bluetooth menu.", "HID_CONNECT_REJECTED");
                return;
            }
            call.resolve(new JSObject().put("connecting", true).put("connected", false));
        } catch (Exception exception) {
            call.reject("Could not connect to the paired TV over Bluetooth: " + exception.getMessage(), "HID_CONNECT_FAILED", exception);
        }
    }

    @PluginMethod
    public void sendAction(PluginCall call) {
        if (connectedDevice == null || hid == null) { call.reject("Connect to a TV over Bluetooth first.", "HID_NOT_CONNECTED"); return; }
        String action = call.getString("action");
        try {
            if ("power".equals(action)) {
                sendSystemControl((byte) 0x01);
                call.resolve();
                return;
            }
            int consumer = consumerUsage(action);
            if (consumer != 0) {
                sendConsumer(consumer);
                call.resolve();
                return;
            }
            int key = keyboardUsage(action);
            if (key == 0) {
                call.reject("This command is not available through Bluetooth keyboard HID.", "HID_ACTION_UNSUPPORTED");
                return;
            }
            sendKeyboard(key, 0);
            call.resolve();
        } catch (Exception exception) {
            call.reject("Could not send the Bluetooth remote command: " + exception.getMessage(), "HID_SEND_FAILED", exception);
        }
    }

    @PluginMethod
    public void sendKey(PluginCall call) {
        if (connectedDevice == null || hid == null) { call.reject("Connect to a TV over Bluetooth first.", "HID_NOT_CONNECTED"); return; }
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
        try {
            sendKeyboard(usage, modifier);
            call.resolve();
        } catch (Exception exception) {
            call.reject("Could not send the Bluetooth keyboard key: " + exception.getMessage(), "HID_SEND_FAILED", exception);
        }
    }

    @PluginMethod
    public void sendText(PluginCall call) {
        String value = call.getString("text", "");
        if (value.length() > 512) {
            call.reject("Bluetooth text input is limited to 512 characters per request.", "TEXT_TOO_LONG");
            return;
        }
        try {
            for (int i = 0; i < value.length(); i++) {
                String character = String.valueOf(value.charAt(i));
                int usage = characterUsage(character);
                if (usage == 0) throw new IllegalArgumentException("Text contains a character not supported by the US Bluetooth keyboard layout.");
                sendKeyboard(usage, requiresShift(character) ? 0x02 : 0);
            }
            call.resolve();
        } catch (Exception exception) {
            call.reject(exception.getMessage(), "HID_TEXT_FAILED", exception);
        }
    }

    private void sendKeyboard(int usage, int modifier) {
        if (hid == null || connectedDevice == null) throw new IllegalStateException("Bluetooth TV is not connected.");
        byte[] report = new byte[] {(byte)modifier, 0, (byte)usage, 0, 0, 0, 0, 0};
        if (!hid.sendReport(connectedDevice, 1, report)) throw new IllegalStateException("The TV rejected the keyboard report.");
        if (!hid.sendReport(connectedDevice, 1, new byte[8])) throw new IllegalStateException("The TV did not acknowledge the keyboard key release.");
    }

    private void sendSystemControl(byte usage) {
        if (hid == null || connectedDevice == null) throw new IllegalStateException("Bluetooth TV is not connected.");
        if (!hid.sendReport(connectedDevice, 4, new byte[] {usage})) throw new IllegalStateException("The TV rejected the system-control report.");
        if (!hid.sendReport(connectedDevice, 4, new byte[] {0})) throw new IllegalStateException("The TV did not acknowledge the system-control release.");
    }

    @PluginMethod
    public void movePointer(PluginCall call) {
        if (connectedDevice == null || hid == null) { call.reject("Connect to a TV over Bluetooth first.", "HID_NOT_CONNECTED"); return; }
        int dx = Math.max(-127, Math.min(127, call.getInt("dx", 0)));
        int dy = Math.max(-127, Math.min(127, call.getInt("dy", 0)));
        try {
            sendPointer(0, dx, dy, 0);
            call.resolve();
        } catch (Exception exception) {
            call.reject("Could not move the Bluetooth pointer: " + exception.getMessage(), "HID_POINTER_FAILED", exception);
        }
    }

    @PluginMethod
    public void clickPointer(PluginCall call) {
        if (connectedDevice == null || hid == null) { call.reject("Connect to a TV over Bluetooth first.", "HID_NOT_CONNECTED"); return; }
        String button = call.getString("button", "left");
        int mask = "right".equals(button) ? 0x02 : 0x01;
        try {
            sendPointer(mask, 0, 0, 0);
            sendPointer(0, 0, 0, 0);
            call.resolve();
        } catch (Exception exception) {
            call.reject("Could not click with the Bluetooth pointer: " + exception.getMessage(), "HID_POINTER_FAILED", exception);
        }
    }

    private void sendPointer(int buttons, int dx, int dy, int wheel) {
        if (hid == null || connectedDevice == null) throw new IllegalStateException("Bluetooth TV is not connected.");
        byte[] report = new byte[] {(byte)buttons, (byte)dx, (byte)dy, (byte)wheel};
        if (!hid.sendReport(connectedDevice, 3, report)) throw new IllegalStateException("The TV rejected the mouse report.");
    }

    private void sendConsumer(int usage) {
        if (hid == null || connectedDevice == null) throw new IllegalStateException("Bluetooth TV is not connected.");
        byte[] report = new byte[] {(byte)usage, (byte)(usage >> 8)};
        if (!hid.sendReport(connectedDevice, 2, report)) throw new IllegalStateException("The TV rejected the media-control report.");
        if (!hid.sendReport(connectedDevice, 2, new byte[2])) throw new IllegalStateException("The TV did not acknowledge the media-control release.");
    }

    private int consumerUsage(String action) {
        if (action == null) return 0;
        switch (action) {
            case "volume_up": return 0x00E9;
            case "volume_down": return 0x00EA;
            case "mute": return 0x00E2;
            case "channel_up": return 0x009C;
            case "channel_down": return 0x009D;
            case "input": return 0x01A2;
            case "voice": return 0x0CF0;
            case "play_pause": return 0x00CD;
            case "rewind": return 0x00B4;
            case "fast_forward": return 0x00B3;
            default: return 0;
        }
    }

    private int keyboardUsage(String action) {
        if (action == null) return 0;
        switch (action) {
            case "up": return 0x52;
            case "down": return 0x51;
            case "left": return 0x50;
            case "right": return 0x4F;
            case "ok": return 0x28;
            case "back": case "escape": return 0x29;
            case "home": return 0x4A;
            case "menu": return 0x65;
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
        if (hid != null && connectedDevice != null) {
            try { hid.disconnect(connectedDevice); } catch (SecurityException ignored) { }
        }
        connectedDevice = null;
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (hid != null) {
            try {
                if (connectedDevice != null) hid.disconnect(connectedDevice);
                if (appRegistered) hid.unregisterApp();
                bluetoothAdapter().closeProfileProxy(BluetoothProfile.HID_DEVICE, hid);
            } catch (Exception ignored) { }
        }
        super.handleOnDestroy();
    }
}
