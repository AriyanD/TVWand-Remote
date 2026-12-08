package com.pulsecast.tvbridge;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.net.InetAddress;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

@CapacitorPlugin(name = "AndroidTvRemote")
public class AndroidTvRemotePlugin extends Plugin {
    private static final String SERVICE_TYPE = "_androidtvremote2._tcp.";
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @PluginMethod
    public void discover(PluginCall call) {
        final int timeoutMs = Math.max(1500, Math.min(call.getInt("timeoutMs", 6500), 15000));
        final Context context = getContext();
        final NsdManager nsd = (NsdManager) context.getSystemService(Context.NSD_SERVICE);
        if (nsd == null) {
            call.reject("Android network service discovery is unavailable.", "DISCOVERY_UNAVAILABLE");
            return;
        }

        final JSArray devices = new JSArray();
        final Set<String> seen = new HashSet<>();
        final AtomicBoolean finished = new AtomicBoolean(false);
        final AtomicReference<NsdManager.DiscoveryListener> listenerRef = new AtomicReference<>();

        final Runnable finish = () -> {
            if (!finished.compareAndSet(false, true)) return;
            NsdManager.DiscoveryListener activeListener = listenerRef.get();
            if (activeListener != null) {
                try {
                    nsd.stopServiceDiscovery(activeListener);
                } catch (IllegalArgumentException ignored) {
                    // Discovery may already have stopped after an OS callback.
                }
            }
            JSObject result = new JSObject();
            result.put("devices", devices);
            call.resolve(result);
        };

        final NsdManager.ResolveListener resolveListener = new NsdManager.ResolveListener() {
            @Override
            public void onResolveFailed(NsdServiceInfo serviceInfo, int errorCode) { }

            @Override
            public void onServiceResolved(NsdServiceInfo serviceInfo) {
                InetAddress address = serviceInfo.getHost();
                if (address == null) return;
                String host = address.getHostAddress();
                if (host == null || host.isEmpty()) return;
                String key = host + ":" + serviceInfo.getPort();
                synchronized (seen) {
                    if (!seen.add(key) || finished.get()) return;
                }
                JSObject device = new JSObject();
                device.put("id", "android-tv:" + key);
                device.put("name", serviceInfo.getServiceName() == null ? "Android TV" : serviceInfo.getServiceName());
                device.put("host", host);
                device.put("port", serviceInfo.getPort());
                synchronized (devices) {
                    devices.put(device);
                }
            }
        };

        final NsdManager.DiscoveryListener listener = new NsdManager.DiscoveryListener() {
            @Override
            public void onDiscoveryStarted(String serviceType) { }

            @Override
            public void onServiceFound(NsdServiceInfo serviceInfo) {
                if (finished.get() || !SERVICE_TYPE.equalsIgnoreCase(serviceInfo.getServiceType())) return;
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                        nsd.resolveService(serviceInfo, context.getMainExecutor(), resolveListener);
                    } else {
                        nsd.resolveService(serviceInfo, resolveListener);
                    }
                } catch (IllegalArgumentException ignored) { }
            }

            @Override
            public void onServiceLost(NsdServiceInfo serviceInfo) { }

            @Override
            public void onDiscoveryStopped(String serviceType) { }

            @Override
            public void onStartDiscoveryFailed(String serviceType, int errorCode) {
                if (finished.compareAndSet(false, true)) {
                    JSObject error = new JSObject();
                    error.put("code", errorCode);
                    call.reject("Could not start Android TV discovery (NSD error " + errorCode + ").", "DISCOVERY_FAILED", error);
                }
            }

            @Override
            public void onStopDiscoveryFailed(String serviceType, int errorCode) { }
        };
        listenerRef.set(listener);

        try {
            nsd.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, listener);
            mainHandler.postDelayed(finish, timeoutMs);
        } catch (SecurityException exception) {
            call.reject("Android denied local network discovery. Check app network permissions.", "PERMISSION_DENIED", exception);
        } catch (IllegalArgumentException exception) {
            call.reject("Android rejected the Android TV discovery request.", "DISCOVERY_FAILED", exception);
        }
    }
}
