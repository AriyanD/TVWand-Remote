package com.pulsecast.tvbridge;

import android.Manifest;
import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.WifiManager;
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

import java.io.InputStream;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.cert.Certificate;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.security.interfaces.RSAPublicKey;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.X509TrustManager;

@CapacitorPlugin(name = "AndroidTvRemote", permissions = { @Permission(alias = "recordAudio", strings = { Manifest.permission.RECORD_AUDIO }) })
public class AndroidTvRemotePlugin extends Plugin {
    private static final String SERVICE_TYPE = "_androidtvremote2._tcp.";
    private static final int PAIRING_PORT = 6467;
    private static final int REMOTE_PORT = 6466;
    private static final int STATUS_OK = 200;
    private static final int REQUESTED_FEATURES = 1 | 2 | 4 | 8 | 32 | 64;
    private static final char[] IDENTITY_PASSWORD = "PulseCastRemoteIdentityV1".toCharArray();

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService ioExecutor = Executors.newCachedThreadPool();
    private final Map<String, PairingState> pairingSessions = new ConcurrentHashMap<>();
    private final Object remoteWriteLock = new Object();
    private final AtomicBoolean remoteRunning = new AtomicBoolean(false);
    private AndroidTvIdentity identity;
    private volatile SSLSocket remoteSocket;
    private volatile OutputStream remoteOutput;
    private volatile int activeFeatures;
    private volatile int imeCounter;
    private volatile int imeFieldCounter;
    private Thread remoteReader;
    private final Object voiceMonitor = new Object();
    private volatile int pendingVoiceSessionId = -1;
    private volatile int activeVoiceSessionId = -1;
    private volatile boolean voiceRecording = false;
    private AudioRecord voiceRecorder;
    private Thread voiceThread;

    private static final class PairingState {
        final String id;
        final String host;
        final SSLSocket socket;
        final X509Certificate serverCertificate;
        final KeyStore keyStore;

        PairingState(String id, String host, SSLSocket socket, X509Certificate serverCertificate, KeyStore keyStore) {
            this.id = id;
            this.host = host;
            this.socket = socket;
            this.serverCertificate = serverCertificate;
            this.keyStore = keyStore;
        }
    }

    private synchronized AndroidTvIdentity identity() {
        if (identity == null) identity = new AndroidTvIdentity(getContext());
        return identity;
    }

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
                try { nsd.stopServiceDiscovery(activeListener); }
                catch (IllegalArgumentException ignored) { }
            }
            JSObject result = new JSObject();
            result.put("devices", devices);
            call.resolve(result);
        };

        final NsdManager.ResolveListener resolveListener = new NsdManager.ResolveListener() {
            @Override public void onResolveFailed(NsdServiceInfo serviceInfo, int errorCode) { }
            @Override public void onServiceResolved(NsdServiceInfo serviceInfo) {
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
                synchronized (devices) { devices.put(device); }
            }
        };

        final NsdManager.DiscoveryListener listener = new NsdManager.DiscoveryListener() {
            @Override public void onDiscoveryStarted(String serviceType) { }
            @Override public void onServiceFound(NsdServiceInfo serviceInfo) {
                if (finished.get() || !SERVICE_TYPE.equalsIgnoreCase(serviceInfo.getServiceType())) return;
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                        nsd.resolveService(serviceInfo, context.getMainExecutor(), resolveListener);
                    } else {
                        nsd.resolveService(serviceInfo, resolveListener);
                    }
                } catch (IllegalArgumentException ignored) { }
            }
            @Override public void onServiceLost(NsdServiceInfo serviceInfo) { }
            @Override public void onDiscoveryStopped(String serviceType) { }
            @Override public void onStartDiscoveryFailed(String serviceType, int errorCode) {
                if (finished.compareAndSet(false, true)) {
                    JSObject error = new JSObject();
                    error.put("code", errorCode);
                    call.reject("Could not start Android TV discovery (NSD error " + errorCode + ").", "DISCOVERY_FAILED", error);
                }
            }
            @Override public void onStopDiscoveryFailed(String serviceType, int errorCode) { }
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


    @PluginMethod
    public void discoverRoku(PluginCall call) {
        final int timeoutMs = Math.max(1000, Math.min(call.getInt("timeoutMs", 4500), 10000));
        ioExecutor.execute(() -> {
            WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            WifiManager.MulticastLock multicastLock = null;
            JSArray devices = new JSArray();
            Set<String> seen = new HashSet<>();
            try {
                if (wifi != null) {
                    multicastLock = wifi.createMulticastLock("pulsecast-roku-discovery");
                    multicastLock.setReferenceCounted(false);
                    multicastLock.acquire();
                }
                try (DatagramSocket socket = new DatagramSocket(null)) {
                    socket.setReuseAddress(true);
                    socket.bind(new InetSocketAddress(0));
                    socket.setSoTimeout(250);
                    String request = "M-SEARCH * HTTP/1.1\r\n"
                        + "HOST: 239.255.255.250:1900\r\n"
                        + "MAN: \"ssdp:discover\"\r\n"
                        + "MX: 2\r\n"
                        + "ST: roku:ecp\r\n\r\n";
                    byte[] requestBytes = request.getBytes(StandardCharsets.US_ASCII);
                    socket.send(new DatagramPacket(requestBytes, requestBytes.length, InetAddress.getByName("239.255.255.250"), 1900));
                    long deadline = System.currentTimeMillis() + timeoutMs;
                    byte[] buffer = new byte[4096];
                    while (System.currentTimeMillis() < deadline) {
                        try {
                            DatagramPacket response = new DatagramPacket(buffer, buffer.length);
                            socket.receive(response);
                            String headers = new String(response.getData(), response.getOffset(), response.getLength(), StandardCharsets.US_ASCII);
                            String location = headerValue(headers, "LOCATION");
                            if (location == null) continue;
                            URI uri = new URI(location);
                            String host = uri.getHost();
                            if (host == null || host.trim().isEmpty() || !seen.add(host)) continue;
                            String server = headerValue(headers, "SERVER");
                            JSObject device = new JSObject();
                            device.put("id", "roku:" + host);
                            device.put("host", host);
                            device.put("name", server == null || server.trim().isEmpty() ? "Roku TV" : "Roku • " + server.trim());
                            devices.put(device);
                        } catch (java.net.SocketTimeoutException ignored) {
                            // Continue until the discovery window expires.
                        } catch (Exception ignored) {
                            // Ignore malformed SSDP responses; one device must not abort discovery.
                        }
                    }
                }
                JSObject result = new JSObject();
                result.put("devices", devices);
                call.resolve(result);
            } catch (Exception exception) {
                call.reject("Could not discover Roku devices on the local network: " + safeMessage(exception), "ROKU_DISCOVERY_FAILED", exception);
            } finally {
                if (multicastLock != null && multicastLock.isHeld()) multicastLock.release();
            }
        });
    }

    private String headerValue(String headers, String name) {
        String prefix = name.toLowerCase(java.util.Locale.US) + ":";
        for (String line : headers.split("\\r?\\n")) {
            if (line.toLowerCase(java.util.Locale.US).startsWith(prefix)) return line.substring(line.indexOf(':') + 1).trim();
        }
        return null;
    }

    @PluginMethod
    public void rokuCommand(PluginCall call) {
        String host = call.getString("host");
        String path = call.getString("path");
        if (host == null || host.trim().isEmpty() || path == null
            || !(path.matches("/keypress/[A-Za-z0-9_%.-]{1,120}") || path.equals("/query/device-info"))) {
            call.reject("A valid Roku host and ECP keypress path are required.", "INVALID_ROKU_COMMAND");
            return;
        }
        final String target = host.trim();
        ioExecutor.execute(() -> {
            try (Socket socket = new Socket()) {
                socket.connect(new InetSocketAddress(target, 8060), 4000);
                socket.setSoTimeout(4000);
                OutputStream output = socket.getOutputStream();
                String method = path.equals("/query/device-info") ? "GET" : "POST";
                String request = method + " " + path + " HTTP/1.1\r\n"
                    + "Host: " + target + ":8060\r\n"
                    + (method.equals("POST") ? "Content-Length: 0\r\n" : "")
                    + "Connection: close\r\n\r\n";
                output.write(request.getBytes(StandardCharsets.US_ASCII));
                output.flush();
                BufferedReader reader = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.US_ASCII));
                String status = reader.readLine();
                if (status == null || !(status.contains(" 200 ") || status.contains(" 201 ") || status.contains(" 202 ") || status.contains(" 204 "))) {
                    throw new IllegalStateException(status == null ? "Roku did not return an HTTP response." : "Roku rejected the command: " + status);
                }
                call.resolve();
            } catch (Exception exception) {
                call.reject("Could not send the command to Roku: " + safeMessage(exception), "ROKU_COMMAND_FAILED", exception);
            }
        });
    }

    @PluginMethod
    public void isPaired(PluginCall call) {
        String host = call.getString("host");
        if (host == null || host.trim().isEmpty()) {
            call.reject("TV IP address is required.", "INVALID_HOST");
            return;
        }
        ioExecutor.execute(() -> {
            JSObject result = new JSObject();
            result.put("paired", identity().isPaired(host));
            call.resolve(result);
        });
    }

    @PluginMethod
    public void beginPairing(PluginCall call) {
        String host = call.getString("host");
        if (host == null || host.trim().isEmpty()) {
            call.reject("TV IP address is required.", "INVALID_HOST");
            return;
        }
        final String target = host.trim();
        ioExecutor.execute(() -> {
            SSLSocket socket = null;
            try {
                KeyStore store = identity().loadOrCreate();
                socket = (SSLSocket) tlsFactory(store, null).createSocket();
                socket.connect(new InetSocketAddress(target, PAIRING_PORT), 10000);
                socket.setSoTimeout(60000);
                enableModernTls(socket);
                socket.startHandshake();
                Certificate[] peer = socket.getSession().getPeerCertificates();
                if (peer.length == 0 || !(peer[0] instanceof X509Certificate)) {
                    throw new CertificateException("The TV did not provide an X.509 certificate.");
                }
                X509Certificate serverCertificate = (X509Certificate) peer[0];

                byte[] request = ProtoWire.concat(
                    ProtoWire.stringField(1, "androidtv-remote"),
                    ProtoWire.stringField(2, "PulseCast Remote")
                );
                ProtoWire.writeDelimited(socket.getOutputStream(), ProtoWire.outer(10, request));

                boolean requestAck = false;
                boolean optionsReceived = false;
                boolean configurationAck = false;
                while (!configurationAck) {
                    byte[] message = ProtoWire.readDelimited(socket.getInputStream());
                    if (message == null) throw new IllegalStateException("TV closed the pairing connection.");
                    checkOuterStatus(message);
                    for (ProtoWire.Field field : ProtoWire.fields(message)) {
                        if (field.number == 11 && field.wireType == 2 && !requestAck) {
                            requestAck = true;
                            byte[] encoding = ProtoWire.concat(ProtoWire.varintField(1, 3), ProtoWire.varintField(2, 6));
                            byte[] options = ProtoWire.concat(ProtoWire.messageField(1, encoding), ProtoWire.varintField(3, 1));
                            ProtoWire.writeDelimited(socket.getOutputStream(), ProtoWire.outer(20, options));
                        } else if (field.number == 20 && field.wireType == 2 && !optionsReceived) {
                            optionsReceived = true;
                            byte[] encoding = ProtoWire.concat(ProtoWire.varintField(1, 3), ProtoWire.varintField(2, 6));
                            byte[] configuration = ProtoWire.concat(ProtoWire.messageField(1, encoding), ProtoWire.varintField(2, 1));
                            ProtoWire.writeDelimited(socket.getOutputStream(), ProtoWire.outer(30, configuration));
                        } else if (field.number == 31 && field.wireType == 2) {
                            configurationAck = true;
                        }
                    }
                }

                String sessionId = UUID.randomUUID().toString();
                pairingSessions.put(sessionId, new PairingState(sessionId, target, socket, serverCertificate, store));
                JSObject result = new JSObject();
                result.put("sessionId", sessionId);
                result.put("host", target);
                result.put("codeLength", 6);
                call.resolve(result);
            } catch (Exception exception) {
                if (socket != null) try { socket.close(); } catch (Exception ignored) { }
                call.reject("Could not start secure pairing with this Android TV: " + safeMessage(exception), "PAIRING_START_FAILED", exception);
            }
        });
    }

    @PluginMethod
    public void completePairing(PluginCall call) {
        String sessionId = call.getString("sessionId");
        String code = call.getString("code");
        if (sessionId == null || code == null) {
            call.reject("Pairing session and TV code are required.", "INVALID_PAIRING_INPUT");
            return;
        }
        PairingState state = pairingSessions.get(sessionId);
        if (state == null) {
            call.reject("The pairing session expired. Start pairing again.", "PAIRING_SESSION_EXPIRED");
            return;
        }
        ioExecutor.execute(() -> {
            try {
                byte[] secret = pairingSecret(identity().clientCertificate(state.keyStore), state.serverCertificate, code);
                ProtoWire.writeDelimited(state.socket.getOutputStream(), ProtoWire.outer(40, ProtoWire.bytesField(1, secret)));
                byte[] response = ProtoWire.readDelimited(state.socket.getInputStream());
                if (response == null) throw new IllegalStateException("TV closed the pairing connection before confirming the code.");
                checkOuterStatus(response);
                if (ProtoWire.firstBytes(response, 41) == null) throw new IllegalStateException("TV did not confirm the pairing code.");
                identity().saveServerCertificate(state.keyStore, state.host, state.serverCertificate);
                pairingSessions.remove(sessionId);
                try { state.socket.close(); } catch (Exception ignored) { }
                JSObject result = new JSObject();
                result.put("paired", true);
                result.put("host", state.host);
                call.resolve(result);
            } catch (Exception exception) {
                call.reject("Pairing was not completed: " + safeMessage(exception), "PAIRING_FAILED", exception);
            }
        });
    }

    @PluginMethod
    public void cancelPairing(PluginCall call) {
        String sessionId = call.getString("sessionId");
        PairingState state = sessionId == null ? null : pairingSessions.remove(sessionId);
        if (state != null) {
            ioExecutor.execute(() -> {
                try { state.socket.close(); } catch (Exception ignored) { }
                call.resolve();
            });
        } else {
            call.resolve();
        }
    }

    @PluginMethod
    public void connect(PluginCall call) {
        String host = call.getString("host");
        if (host == null || host.trim().isEmpty()) {
            call.reject("TV IP address is required.", "INVALID_HOST");
            return;
        }
        final String target = host.trim();
        ioExecutor.execute(() -> {
            try {
                closeRemoteSession();
                RemoteConnectionService.stop(getContext());
                KeyStore store = identity().loadOrCreate();
                X509Certificate pinned = identity().serverCertificate(store, target);
                if (pinned == null) throw new IllegalStateException("This TV has not been paired with PulseCast yet. Pair it first.");
                SSLSocket socket = (SSLSocket) tlsFactory(store, pinned).createSocket();
                socket.connect(new InetSocketAddress(target, REMOTE_PORT), 10000);
                socket.setSoTimeout(30000);
                enableModernTls(socket);
                socket.startHandshake();

                InputStream input = socket.getInputStream();
                OutputStream output = socket.getOutputStream();
                boolean ready = false;
                int negotiated = 0;
                long deadline = System.currentTimeMillis() + 15000;
                while (!ready && System.currentTimeMillis() < deadline) {
                    byte[] message = ProtoWire.readDelimited(input);
                    if (message == null) throw new IllegalStateException("TV closed the Remote v2 control channel.");
                    checkOuterStatus(message);
                    for (ProtoWire.Field field : ProtoWire.fields(message)) {
                        if (field.number == 1 && field.wireType == 2) {
                            int supported = (int) ProtoWire.firstVarint(field.bytes, 1, 0);
                            negotiated = supported & REQUESTED_FEATURES;
                            if ((negotiated & 2) == 0) throw new IllegalStateException("This TV did not advertise key-control support.");
                            byte[] deviceInfo = ProtoWire.concat(
                                ProtoWire.stringField(1, "PulseCast Remote"),
                                ProtoWire.stringField(2, "PulseCast"),
                                ProtoWire.varintField(3, 1),
                                ProtoWire.stringField(4, "1"),
                                ProtoWire.stringField(5, "com.pulsecast.remote"),
                                ProtoWire.stringField(6, "0.1.0")
                            );
                            byte[] configure = ProtoWire.concat(
                                ProtoWire.varintField(1, negotiated),
                                ProtoWire.messageField(2, deviceInfo)
                            );
                            ProtoWire.writeDelimited(output, ProtoWire.outer(1, configure));
                        } else if (field.number == 2 && field.wireType == 2) {
                            ProtoWire.writeDelimited(output, ProtoWire.outer(2, ProtoWire.varintField(1, negotiated)));
                        } else if (field.number == 8 && field.wireType == 2) {
                            long ping = ProtoWire.firstVarint(field.bytes, 1, 1);
                            ProtoWire.writeDelimited(output, ProtoWire.outer(9, ProtoWire.varintField(1, ping)));
                        } else if (field.number == 40 && field.wireType == 2) {
                            // RemoteStart.started is the TV power state; standby TVs still accept remote commands.
                            ready = true;
                        }
                    }
                }
                if (!ready) throw new IllegalStateException("Timed out waiting for the TV to finish the Remote v2 handshake.");

                socket.setSoTimeout(30000);
                remoteSocket = socket;
                remoteOutput = output;
                activeFeatures = negotiated;
                imeCounter = 0;
                imeFieldCounter = 0;
                remoteRunning.set(true);
                startRemoteReader(socket, input);

                JSObject result = new JSObject();
                result.put("dpad", (negotiated & 2) != 0);
                result.put("volume", (negotiated & 64) != 0);
                result.put("channel", (negotiated & 2) != 0);
                result.put("media", (negotiated & 2) != 0);
                result.put("pointer", false);
                result.put("text", (negotiated & (2 | 4)) != 0);
                result.put("power", (negotiated & (2 | 32)) != 0);
                result.put("voice", (negotiated & 8) != 0);
                result.put("input", (negotiated & 2) != 0);
                result.put("paste", false);
                RemoteConnectionService.start(getContext(), true);
                call.resolve(result);
            } catch (Exception exception) {
                closeRemoteSession();
                call.reject("Could not connect to Android TV Remote v2: " + safeMessage(exception), "REMOTE_CONNECT_FAILED", exception);
            }
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        ioExecutor.execute(() -> {
            closeRemoteSession();
            RemoteConnectionService.stop(getContext());
            call.resolve();
        });
    }

    @PluginMethod
    public void sendAction(PluginCall call) {
        String action = call.getString("action");
        int keyCode = actionKeyCode(action);
        if (keyCode < 0) {
            call.reject("Unsupported Android TV action.", "UNSUPPORTED_ACTION");
            return;
        }
        ioExecutor.execute(() -> {
            try {
                sendKeyInjection(keyCode, 3);
                call.resolve();
            } catch (Exception exception) {
                call.reject("Could not send the TV command: " + safeMessage(exception), "REMOTE_SEND_FAILED", exception);
            }
        });
    }

    @PluginMethod
    public void sendKey(PluginCall call) {
        String key = call.getString("key");
        if (key == null || key.isEmpty()) {
            call.reject("A key is required.", "INVALID_KEY");
            return;
        }
        JSObject modifiers = call.getObject("modifiers");
        boolean ctrl = modifiers != null && modifiers.optBoolean("ctrl", false);
        boolean shift = modifiers != null && modifiers.optBoolean("shift", false);
        boolean alt = modifiers != null && modifiers.optBoolean("alt", false);
        ioExecutor.execute(() -> {
            try {
                int special = specialKeyCode(key);
                if (special >= 0) {
                    sendModifiedKey(special, ctrl, shift, alt);
                } else if (key.length() == 1 && (ctrl || alt)) {
                    KeyStroke stroke = keyStroke(key.charAt(0));
                    if (stroke == null) throw new IllegalArgumentException("This key is not supported.");
                    sendModifiedKey(stroke.keyCode, ctrl, shift || stroke.shift, alt);
                } else {
                    sendTextInternal(key);
                }
                call.resolve();
            } catch (Exception exception) {
                call.reject("Could not send keyboard input: " + safeMessage(exception), "REMOTE_KEY_FAILED", exception);
            }
        });
    }

    @PluginMethod
    public void sendText(PluginCall call) {
        String text = call.getString("text");
        if (text == null || text.isEmpty()) {
            call.resolve();
            return;
        }
        ioExecutor.execute(() -> {
            try {
                sendTextInternal(text);
                call.resolve();
            } catch (Exception exception) {
                call.reject("Could not send text to the TV: " + safeMessage(exception), "REMOTE_TEXT_FAILED", exception);
            }
        });
    }

    @PluginMethod
    public void startVoice(PluginCall call) {
        if ((activeFeatures & 8) == 0 || !remoteRunning.get()) {
            call.reject("Voice audio is not supported by this TV connection.", "VOICE_UNSUPPORTED");
            return;
        }
        if (voiceRecording || activeVoiceSessionId >= 0) {
            call.reject("A voice session is already active.", "VOICE_ALREADY_ACTIVE");
            return;
        }
        if (getPermissionState("recordAudio") != com.getcapacitor.PermissionState.GRANTED) {
            requestPermissionForAlias("recordAudio", call, "startVoicePermissionCallback");
            return;
        }
        startVoiceInternal(call);
    }

    @PermissionCallback
    private void startVoicePermissionCallback(PluginCall call) {
        if (getPermissionState("recordAudio") != com.getcapacitor.PermissionState.GRANTED) {
            call.reject("Microphone permission is required for TV voice search.", "MICROPHONE_PERMISSION_DENIED");
            return;
        }
        startVoiceInternal(call);
    }

    private void startVoiceInternal(PluginCall call) {
        ioExecutor.execute(() -> {
            try {
                synchronized (voiceMonitor) { pendingVoiceSessionId = -1; }
                sendKeyInjection(84, 3); // KEYCODE_SEARCH asks the TV to open a voice session.
                long deadline = System.currentTimeMillis() + 2200;
                int sessionId = -1;
                synchronized (voiceMonitor) {
                    while (pendingVoiceSessionId < 0 && System.currentTimeMillis() < deadline) {
                        voiceMonitor.wait(Math.max(1, deadline - System.currentTimeMillis()));
                    }
                    sessionId = pendingVoiceSessionId;
                }
                if (sessionId < 0) throw new IllegalStateException("The TV did not start a voice session.");
                sendRemote(ProtoWire.outer(30, ProtoWire.varintField(1, sessionId)));

                int sampleRate = 8000;
                int minBuffer = AudioRecord.getMinBufferSize(sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                if (minBuffer <= 0) throw new IllegalStateException("This phone does not support 8 kHz microphone capture.");
                int bufferSize = Math.max(minBuffer, 16384);
                activeVoiceSessionId = sessionId;
                AudioRecord recorder = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,
                    sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufferSize);
                if (recorder.getState() != AudioRecord.STATE_INITIALIZED) {
                    recorder.release();
                    throw new IllegalStateException("Android could not initialize the microphone.");
                }
                voiceRecorder = recorder;
                voiceRecording = true;
                recorder.startRecording();
                final int capturedSessionId = sessionId;
                voiceThread = new Thread(() -> streamVoiceAudio(recorder, capturedSessionId), "pulsecast-tv-voice");
                voiceThread.setDaemon(true);
                voiceThread.start();
                call.resolve();
            } catch (Exception exception) {
                stopVoiceCapture(true);
                call.reject("Could not start voice search: " + safeMessage(exception), "VOICE_START_FAILED", exception);
            }
        });
    }

    private void streamVoiceAudio(AudioRecord recorder, int sessionId) {
        byte[] chunk = new byte[8192];
        try {
            while (voiceRecording && remoteRunning.get()) {
                int offset = 0;
                while (offset < chunk.length && voiceRecording) {
                    int count = recorder.read(chunk, offset, chunk.length - offset);
                    if (count < 0) throw new IllegalStateException("Microphone capture stopped unexpectedly.");
                    if (count == 0) continue;
                    offset += count;
                }
                if (!voiceRecording) break;
                byte[] samples = Arrays.copyOf(chunk, chunk.length);
                byte[] payload = ProtoWire.concat(ProtoWire.varintField(1, sessionId), ProtoWire.bytesField(2, samples));
                sendRemote(ProtoWire.outer(31, payload));
            }
        } catch (Exception exception) {
            JSObject event = new JSObject();
            event.put("message", "Voice audio stream stopped: " + safeMessage(exception));
            notifyListeners("voiceError", event);
        } finally {
            stopVoiceCapture(true);
        }
    }

    @PluginMethod
    public void stopVoice(PluginCall call) {
        stopVoiceCapture(true);
        call.resolve();
    }

    private synchronized void stopVoiceCapture(boolean sendEnd) {
        voiceRecording = false;
        AudioRecord recorder = voiceRecorder;
        voiceRecorder = null;
        if (recorder != null) {
            try { if (recorder.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) recorder.stop(); } catch (Exception ignored) { }
            try { recorder.release(); } catch (Exception ignored) { }
        }
        int sessionId = activeVoiceSessionId;
        activeVoiceSessionId = -1;
        if (sendEnd && sessionId >= 0 && remoteRunning.get()) {
            try { sendRemote(ProtoWire.outer(32, ProtoWire.varintField(1, sessionId))); } catch (Exception ignored) { }
        }
    }

    private void startRemoteReader(SSLSocket socket, InputStream input) {
        remoteReader = new Thread(() -> {
            String reason = "The TV closed the remote connection.";
            try {
                while (remoteRunning.get() && !socket.isClosed()) {
                    byte[] message = ProtoWire.readDelimited(input);
                    if (message == null) break;
                    checkOuterStatus(message);
                    handleRemoteMessage(message);
                }
            } catch (Exception exception) {
                reason = safeMessage(exception);
            } finally {
                if (remoteSocket == socket && remoteRunning.get()) {
                    closeRemoteSession();
                    JSObject event = new JSObject();
                    event.put("reason", reason);
                    notifyListeners("connectionLost", event);
                }
            }
        }, "pulsecast-android-tv-reader");
        remoteReader.setDaemon(true);
        remoteReader.start();
    }

    private void handleRemoteMessage(byte[] message) throws Exception {
        for (ProtoWire.Field field : ProtoWire.fields(message)) {
            if (field.number == 8 && field.wireType == 2) {
                long ping = ProtoWire.firstVarint(field.bytes, 1, 1);
                sendRemote(ProtoWire.outer(9, ProtoWire.varintField(1, ping)));
            } else if (field.number == 21 && field.wireType == 2) {
                synchronized (remoteWriteLock) {
                    imeCounter = (int) ProtoWire.firstVarint(field.bytes, 1, imeCounter);
                    imeFieldCounter = (int) ProtoWire.firstVarint(field.bytes, 2, imeFieldCounter);
                }
            } else if (field.number == 30 && field.wireType == 2) {
                int sessionId = (int) ProtoWire.firstVarint(field.bytes, 1, -1);
                synchronized (voiceMonitor) {
                    pendingVoiceSessionId = sessionId;
                    voiceMonitor.notifyAll();
                }
            } else if (field.number == 50 && field.wireType == 2) {
                JSObject volume = new JSObject();
                volume.put("max", (int) ProtoWire.firstVarint(field.bytes, 6, 0));
                volume.put("level", (int) ProtoWire.firstVarint(field.bytes, 7, 0));
                volume.put("muted", ProtoWire.firstVarint(field.bytes, 8, 0) != 0);
                notifyListeners("volumeChanged", volume);
            }
        }
    }

    private void sendTextInternal(String text) throws Exception {
        synchronized (remoteWriteLock) {
            if (!remoteRunning.get()) throw new IllegalStateException("The TV is not connected.");
            if ((activeFeatures & 4) != 0) {
                int caret = Math.max(0, text.length() - 1);
                byte[] imeObject = ProtoWire.concat(
                    ProtoWire.varintField(1, caret),
                    ProtoWire.varintField(2, caret),
                    ProtoWire.stringField(3, text)
                );
                byte[] editInfo = ProtoWire.concat(
                    ProtoWire.varintField(1, 1),
                    ProtoWire.messageField(2, imeObject)
                );
                byte[] batch = ProtoWire.concat(
                    ProtoWire.varintField(1, imeCounter),
                    ProtoWire.varintField(2, imeFieldCounter),
                    ProtoWire.messageField(3, editInfo)
                );
                sendRemote(ProtoWire.outer(21, batch));
                return;
            }
            for (int i = 0; i < text.length(); i++) {
                KeyStroke stroke = keyStroke(text.charAt(i));
                if (stroke == null) throw new IllegalArgumentException("This TV does not support IME text entry for that character.");
                sendModifiedKey(stroke.keyCode, false, stroke.shift, false);
            }
        }
    }

    private void sendModifiedKey(int keyCode, boolean ctrl, boolean shift, boolean alt) throws Exception {
        synchronized (remoteWriteLock) {
            if (ctrl) sendKeyInjection(113, 1);
            if (alt) sendKeyInjection(57, 1);
            if (shift) sendKeyInjection(59, 1);
            sendKeyInjection(keyCode, 3);
            if (shift) sendKeyInjection(59, 2);
            if (alt) sendKeyInjection(57, 2);
            if (ctrl) sendKeyInjection(113, 2);
        }
    }

    private void sendKeyInjection(int keyCode, int direction) throws Exception {
        if (!remoteRunning.get()) throw new IllegalStateException("The TV is not connected.");
        byte[] keyInject = ProtoWire.concat(ProtoWire.varintField(1, keyCode), ProtoWire.varintField(2, direction));
        sendRemote(ProtoWire.outer(10, keyInject));
    }

    private void sendRemote(byte[] message) throws Exception {
        OutputStream output = remoteOutput;
        if (output == null || !remoteRunning.get()) throw new IllegalStateException("The TV is not connected.");
        synchronized (remoteWriteLock) {
            ProtoWire.writeDelimited(output, message);
        }
    }

    private void closeRemoteSession() {
        stopVoiceCapture(true);
        remoteRunning.set(false);
        SSLSocket socket = remoteSocket;
        remoteSocket = null;
        remoteOutput = null;
        if (socket != null) try { socket.close(); } catch (Exception ignored) { }
    }

    private SSLSocketFactory tlsFactory(KeyStore store, X509Certificate pinnedCertificate) throws Exception {
        KeyManagerFactory keyManagers = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        keyManagers.init(store, IDENTITY_PASSWORD);
        X509TrustManager trustManager = new X509TrustManager() {
            @Override public void checkClientTrusted(X509Certificate[] chain, String authType) { }
            @Override public void checkServerTrusted(X509Certificate[] chain, String authType) throws CertificateException {
                if (pinnedCertificate == null) return;
                if (chain == null || chain.length == 0) throw new CertificateException("TV certificate is missing.");
                try {
                    if (!MessageDigest.isEqual(pinnedCertificate.getEncoded(), chain[0].getEncoded())) {
                        throw new CertificateException("The TV certificate changed. Pair this TV again to establish trust.");
                    }
                } catch (CertificateException exception) {
                    throw exception;
                } catch (Exception exception) {
                    throw new CertificateException("Could not verify the saved TV certificate.", exception);
                }
            }
            @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
        };
        SSLContext context = SSLContext.getInstance("TLS");
        context.init(keyManagers.getKeyManagers(), new javax.net.ssl.TrustManager[]{trustManager}, new SecureRandom());
        return context.getSocketFactory();
    }

    private void enableModernTls(SSLSocket socket) {
        try {
            List<String> supported = Arrays.asList(socket.getSupportedProtocols());
            if (supported.contains("TLSv1.3") && supported.contains("TLSv1.2")) {
                socket.setEnabledProtocols(new String[]{"TLSv1.3", "TLSv1.2"});
            } else if (supported.contains("TLSv1.2")) {
                socket.setEnabledProtocols(new String[]{"TLSv1.2"});
            }
        } catch (Exception ignored) { }
    }

    private byte[] pairingSecret(X509Certificate clientCertificate, X509Certificate serverCertificate, String rawCode) throws Exception {
        String code = rawCode.trim().toUpperCase();
        if (code.length() != 6) throw new IllegalArgumentException("Enter all six hexadecimal characters shown on the TV.");
        byte[] codeBytes = new byte[3];
        for (int i = 0; i < 3; i++) {
            int high = Character.digit(code.charAt(i * 2), 16);
            int low = Character.digit(code.charAt(i * 2 + 1), 16);
            if (high < 0 || low < 0) throw new IllegalArgumentException("The TV code must contain only 0–9 and A–F.");
            codeBytes[i] = (byte) ((high << 4) | low);
        }
        if (!(clientCertificate.getPublicKey() instanceof RSAPublicKey) || !(serverCertificate.getPublicKey() instanceof RSAPublicKey)) {
            throw new IllegalStateException("Android TV Remote v2 requires RSA certificates.");
        }
        RSAPublicKey client = (RSAPublicKey) clientCertificate.getPublicKey();
        RSAPublicKey server = (RSAPublicKey) serverCertificate.getPublicKey();
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        digest.update(unsignedBytes(client.getModulus()));
        digest.update(unsignedBytes(client.getPublicExponent()));
        digest.update(unsignedBytes(server.getModulus()));
        digest.update(unsignedBytes(server.getPublicExponent()));
        digest.update(codeBytes, 1, 2);
        byte[] secret = digest.digest();
        if (secret[0] != codeBytes[0]) {
            throw new IllegalArgumentException("That code does not match the TV check character. Check the six characters and try again.");
        }
        return secret;
    }

    private byte[] unsignedBytes(BigInteger value) {
        byte[] bytes = value.toByteArray();
        if (bytes.length > 1 && bytes[0] == 0) return Arrays.copyOfRange(bytes, 1, bytes.length);
        return bytes;
    }

    private void checkOuterStatus(byte[] message) throws Exception {
        long status = ProtoWire.firstVarint(message, 2, STATUS_OK);
        if (status != STATUS_OK) {
            if (status == 402) throw new IllegalStateException("The TV rejected the pairing code. Check it and try again.");
            if (status == 401) throw new IllegalStateException("The TV rejected the pairing configuration.");
            throw new IllegalStateException("The TV returned pairing status " + status + ".");
        }
    }

    private int actionKeyCode(String action) {
        if (action == null) return -1;
        switch (action) {
            case "power": return 26;
            case "back": return 4;
            case "forward": return 125;
            case "home": return 3;
            case "menu": return 82;
            case "input": return 178;
            case "voice": return 84;
            case "up": return 19;
            case "down": return 20;
            case "left": return 21;
            case "right": return 22;
            case "ok": return 23;
            case "volume_up": return 24;
            case "volume_down": return 25;
            case "mute": return 164;
            case "play_pause": return 85;
            case "rewind": return 89;
            case "fast_forward": return 90;
            case "channel_up": return 166;
            case "channel_down": return 167;
            default: return -1;
        }
    }

    private int specialKeyCode(String key) {
        switch (key) {
            case "Backspace": return 67;
            case "Enter": return 66;
            case "Space": return 62;
            case "Tab": return 61;
            case "Escape": return 111;
            case "ArrowUp": return 19;
            case "ArrowDown": return 20;
            case "ArrowLeft": return 21;
            case "ArrowRight": return 22;
            default: return -1;
        }
    }

    private static final class KeyStroke {
        final int keyCode;
        final boolean shift;
        KeyStroke(int keyCode, boolean shift) { this.keyCode = keyCode; this.shift = shift; }
    }

    private KeyStroke keyStroke(char value) {
        if (value >= 'a' && value <= 'z') return new KeyStroke(29 + (value - 'a'), false);
        if (value >= 'A' && value <= 'Z') return new KeyStroke(29 + (value - 'A'), true);
        if (value >= '1' && value <= '9') return new KeyStroke(8 + (value - '1'), false);
        if (value == '0') return new KeyStroke(7, false);
        switch (value) {
            case ' ': return new KeyStroke(62, false);
            case ',': return new KeyStroke(55, false);
            case '.': return new KeyStroke(56, false);
            case '-': return new KeyStroke(69, false);
            case '=': return new KeyStroke(70, false);
            case '[': return new KeyStroke(71, false);
            case ']': return new KeyStroke(72, false);
            case '\\': return new KeyStroke(73, false);
            case ';': return new KeyStroke(74, false);
            case '\'': return new KeyStroke(75, false);
            case '/': return new KeyStroke(76, false);
            case '@': return new KeyStroke(77, false);
            case '+': return new KeyStroke(70, true);
            case '!': return new KeyStroke(8, true);
            case '#': return new KeyStroke(9, true);
            case '$': return new KeyStroke(10, true);
            case '%': return new KeyStroke(11, true);
            case '^': return new KeyStroke(12, true);
            case '&': return new KeyStroke(14, true);
            case '*': return new KeyStroke(15, true);
            case '(': return new KeyStroke(16, true);
            case ')': return new KeyStroke(7, true);
            case '_': return new KeyStroke(69, true);
            case '{': return new KeyStroke(71, true);
            case '}': return new KeyStroke(72, true);
            case '|': return new KeyStroke(73, true);
            case ':': return new KeyStroke(74, true);
            case '"': return new KeyStroke(75, true);
            case '<': return new KeyStroke(55, true);
            case '>': return new KeyStroke(56, true);
            case '?': return new KeyStroke(76, true);
            default: return null;
        }
    }

    private String safeMessage(Exception exception) {
        // Exception messages can contain hostnames, addresses, protocol data, or other
        // implementation details. Keep native diagnostics in local logs, not WebView errors.
        return "Please try again.";
    }

    // Let the connection service hold wake / Wi-Fi locks only while the app is actually in use.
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

    // Keep active sockets while the foreground service owns the connection; otherwise release plugin resources.
    @Override
    protected void handleOnDestroy() {
        if (!RemoteConnectionService.isKeepingConnection()) {
            closeRemoteSession();
            for (PairingState state : pairingSessions.values()) {
                try { state.socket.close(); } catch (Exception ignored) { }
            }
            pairingSessions.clear();
            ioExecutor.shutdownNow();
        }
        super.handleOnDestroy();
    }
}
