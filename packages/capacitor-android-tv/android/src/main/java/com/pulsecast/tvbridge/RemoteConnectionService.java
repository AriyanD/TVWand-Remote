package com.pulsecast.tvbridge;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

public final class RemoteConnectionService extends Service {
    private static final String CHANNEL_ID = "tv_connection";
    private static final int NOTIFICATION_ID = 0x5043;
    private static final String ACTION_STOP = "com.pulsecast.tvbridge.STOP_CONNECTION_SERVICE";

    public static void start(Context context) {
        Intent intent = new Intent(context, RemoteConnectionService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent);
        else context.startService(intent);
    }

    public static void stop(Context context) {
        Intent intent = new Intent(context, RemoteConnectionService.class);
        intent.setAction(ACTION_STOP);
        context.startService(intent);
    }

    @Override public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "TV connection", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Keeps the active TV remote connection available while PulseCast is in the background.");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopForeground(true);
            stopSelf(startId);
            return START_NOT_STICKY;
        }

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
        return START_STICKY;
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
