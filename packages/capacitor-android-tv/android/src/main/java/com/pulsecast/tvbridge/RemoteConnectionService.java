package com.pulsecast.tvbridge;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

/**
 * Foreground service that keeps the process (and therefore the TV socket / Bluetooth HID link) alive
 * while the app is in the background.
 *
 * Power policy (this is what keeps the battery usage low):
 *  - App visible: no CPU wake lock (the screen already keeps the CPU awake). The Wi-Fi lock is held only
 *    here, because disabling Wi-Fi power-save is only useful while the user is actually pressing keys.
 *  - App in the background: the Wi-Fi lock is released right away and the CPU wake lock is held for a
 *    short grace period only ({@link #BACKGROUND_GRACE_MS}) so quick app switches keep the link. After
 *    that the service just keeps the process alive and holds no wake lock at all.
 *
 * Previously a CPU wake lock and a Wi-Fi high-performance lock were held for as long as a TV was
 * connected, even with the screen off, which kept the phone from ever entering deep sleep.
 */
public final class RemoteConnectionService extends Service {
    private static final String TAG = "RemoteConnectionService";
    private static final String CHANNEL_ID = "tv_connection";
    private static final int NOTIFICATION_ID = 0x5043;
    private static final String EXTRA_WIFI = "keep_wifi_awake";
    /** How long the CPU stays awake after the app leaves the foreground. */
    private static final long BACKGROUND_GRACE_MS = 2 * 60 * 1000L;

    private static volatile boolean keepAliveRequested = false;
    /** True while the activity is resumed. Updated by the plugins from the Activity lifecycle. */
    private static volatile boolean appInteractive = true;
    private static volatile RemoteConnectionService instance;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock cpuWakeLock;
    private WifiManager.WifiLock wifiLock;
    private boolean wantWifi;
    private boolean backgroundGraceStarted;

    public static boolean isKeepingConnection() { return keepAliveRequested; }

    public static void start(Context context, boolean keepWifiAwake) {
        keepAliveRequested = true;
        Intent intent = new Intent(context, RemoteConnectionService.class).putExtra(EXTRA_WIFI, keepWifiAwake);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent);
            else context.startService(intent);
        } catch (RuntimeException exception) {
            // Android 12+ refuses to start a foreground service from the background
            // (ForegroundServiceStartNotAllowedException). The connection itself still works.
            Log.w(TAG, "Could not start the connection service", exception);
            keepAliveRequested = instance != null;
        }
    }

    public static void stop(Context context) {
        keepAliveRequested = false;
        context.stopService(new Intent(context, RemoteConnectionService.class));
    }

    /** Called from the plugins' onResume / onPause. Safe to call from any thread and when no service runs. */
    public static void setInteractive(boolean interactive) {
        appInteractive = interactive;
        final RemoteConnectionService service = instance;
        if (service != null) service.handler.post(service::applyLocks);
    }

    @Override public void onCreate() {
        super.onCreate();
        instance = this;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "TV connection", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Keeps the active TV remote connection available while PulseCast is in the background.");
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        Notification notification;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            notification = new Notification.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
                .setContentTitle("PulseCast Remote")
                .setContentText("Keeping your TV connection active")
                .setCategory(Notification.CATEGORY_SERVICE)
                .setOngoing(true)
                .build();
        } else {
            notification = new Notification.Builder(this)
                .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
                .setContentTitle("PulseCast Remote")
                .setContentText("Keeping your TV connection active")
                .setOngoing(true)
                .build();
        }
        startForeground(NOTIFICATION_ID, notification);
        if (intent != null && intent.getBooleanExtra(EXTRA_WIFI, false)) wantWifi = true;
        applyLocks();
        return START_NOT_STICKY;
    }

    /** Main thread only. Brings the held locks in line with the current foreground / background state. */
    private void applyLocks() {
        if (appInteractive) {
            backgroundGraceStarted = false;
            releaseCpuLock();
            if (wantWifi) acquireWifiLock();
        } else {
            releaseWifiLock();
            // Start the grace window once per trip to the background; repeated start() calls must not extend it.
            if (!backgroundGraceStarted) {
                backgroundGraceStarted = true;
                acquireCpuLock(BACKGROUND_GRACE_MS);
            }
        }
    }

    private void acquireCpuLock(long timeoutMs) {
        try {
            if (cpuWakeLock == null) {
                PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (power == null) return;
                cpuWakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PulseCastRemote:Connection");
                cpuWakeLock.setReferenceCounted(false);
            }
            // Always with a timeout: a forgotten lock can never drain the battery for more than the grace period.
            cpuWakeLock.acquire(timeoutMs);
        } catch (RuntimeException exception) {
            Log.w(TAG, "Could not acquire the CPU wake lock", exception);
        }
    }

    private void releaseCpuLock() {
        try {
            if (cpuWakeLock != null && cpuWakeLock.isHeld()) cpuWakeLock.release();
        } catch (RuntimeException ignored) { }
    }

    @SuppressWarnings("deprecation")
    private void acquireWifiLock() {
        try {
            if (wifiLock == null) {
                WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wifi == null) return;
                // LOW_LATENCY (API 29+) only takes effect while the app is visible, which is exactly when we hold it.
                int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                    : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                wifiLock = wifi.createWifiLock(mode, "PulseCastRemote:WifiConnection");
                wifiLock.setReferenceCounted(false);
            }
            if (!wifiLock.isHeld()) wifiLock.acquire();
        } catch (RuntimeException exception) {
            Log.w(TAG, "Could not acquire the Wi-Fi lock", exception);
        }
    }

    private void releaseWifiLock() {
        try {
            if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        } catch (RuntimeException ignored) { }
    }

    @Override public void onDestroy() {
        keepAliveRequested = false;
        if (instance == this) instance = null;
        handler.removeCallbacksAndMessages(null);
        releaseWifiLock();
        releaseCpuLock();
        stopForeground(true);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
