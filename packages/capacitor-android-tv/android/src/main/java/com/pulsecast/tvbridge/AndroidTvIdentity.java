package com.pulsecast.tvbridge;

import android.content.Context;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.security.auth.x500.X500Principal;

/**
 * Persists the Remote v2 client identity and each paired TV certificate.
 * On Android 6+ the PKCS12 payload is encrypted with an AES key held by Android Keystore.
 * Android 5.1 falls back to the app-private files directory, which is still sandboxed.
 */
final class AndroidTvIdentity {
    private static final String CLIENT_ALIAS = "pulsecast-client";
    private static final char[] STORE_PASSWORD = "PulseCastRemoteIdentityV1".toCharArray();
    private static final String FILE_NAME = "pulsecast-android-tv-identity.bin";
    private static final String AES_ALIAS = "pulsecast-remote-v2-storage";
    private static final byte[] SHA256_WITH_RSA_OID = new byte[]{
        0x2A, (byte) 0x86, 0x48, (byte) 0x86, (byte) 0xF7, 0x0D, 0x01, 0x01, 0x0B
    };
    private final Context context;

    AndroidTvIdentity(Context context) {
        this.context = context.getApplicationContext();
    }

    synchronized KeyStore loadOrCreate() throws Exception {
        File file = new File(context.getFilesDir(), FILE_NAME);
        if (file.exists()) {
            byte[] stored = readAll(file);
            byte[] payload = Build.VERSION.SDK_INT >= 23 ? decrypt(stored) : stored;
            KeyStore store = KeyStore.getInstance("PKCS12");
            store.load(new ByteArrayInputStream(payload), STORE_PASSWORD);
            if (!store.containsAlias(CLIENT_ALIAS)) throw new IllegalStateException("Saved Android TV identity is incomplete.");
            return store;
        }

        KeyStore store = KeyStore.getInstance("PKCS12");
        store.load(null, STORE_PASSWORD);
        KeyPair pair = generateRsaKeyPair();
        X509Certificate certificate = createCertificate(pair);
        store.setKeyEntry(CLIENT_ALIAS, pair.getPrivate(), STORE_PASSWORD, new java.security.cert.Certificate[]{certificate});
        persist(store);
        return store;
    }

    synchronized void saveServerCertificate(KeyStore store, String host, X509Certificate certificate) throws Exception {
        store.setCertificateEntry(serverAlias(host), certificate);
        persist(store);
    }

    X509Certificate serverCertificate(KeyStore store, String host) throws Exception {
        java.security.cert.Certificate certificate = store.getCertificate(serverAlias(host));
        return certificate instanceof X509Certificate ? (X509Certificate) certificate : null;
    }

    X509Certificate clientCertificate(KeyStore store) throws Exception {
        java.security.cert.Certificate certificate = store.getCertificate(CLIENT_ALIAS);
        if (!(certificate instanceof X509Certificate)) throw new IllegalStateException("Client certificate is missing.");
        return (X509Certificate) certificate;
    }

    boolean isPaired(String host) {
        try {
            KeyStore store = loadOrCreate();
            return serverCertificate(store, host) != null;
        } catch (Exception ignored) {
            return false;
        }
    }

    private synchronized void persist(KeyStore store) throws Exception {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        store.store(output, STORE_PASSWORD);
        byte[] payload = output.toByteArray();
        byte[] stored = Build.VERSION.SDK_INT >= 23 ? encrypt(payload) : payload;
        File file = new File(context.getFilesDir(), FILE_NAME);
        try (FileOutputStream stream = new FileOutputStream(file, false)) {
            stream.write(stored);
            stream.flush();
        }
        file.setReadable(false, false);
        file.setReadable(true, true);
        file.setWritable(false, false);
        file.setWritable(true, true);
    }

    private KeyPair generateRsaKeyPair() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048, new SecureRandom());
        return generator.generateKeyPair();
    }

    /** Builds a minimal self-signed X.509 v3 certificate using the platform JCA APIs. */
    static X509Certificate createCertificate(KeyPair pair) throws Exception {
        long now = System.currentTimeMillis();
        X500Principal subject = new X500Principal("CN=PulseCast Remote");
        BigInteger serial = new BigInteger(96, new SecureRandom()).abs().add(BigInteger.ONE);
        byte[] algorithm = derSequence(derValue(0x06, SHA256_WITH_RSA_OID), derValue(0x05, new byte[0]));
        byte[] validity = derSequence(
            derUtcTime(new Date(now - 24L * 60L * 60L * 1000L)),
            derUtcTime(new Date(now + 10L * 365L * 24L * 60L * 60L * 1000L))
        );
        byte[] tbs = derSequence(
            derValue(0xA0, derInteger(BigInteger.valueOf(2))),
            derInteger(serial),
            algorithm,
            subject.getEncoded(),
            validity,
            subject.getEncoded(),
            pair.getPublic().getEncoded()
        );

        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign(pair.getPrivate());
        signer.update(tbs);
        byte[] signature = signer.sign();
        byte[] certificateDer = derSequence(tbs, algorithm, derValue(0x03, concat(new byte[]{0}, signature)));
        return (X509Certificate) CertificateFactory.getInstance("X.509")
            .generateCertificate(new ByteArrayInputStream(certificateDer));
    }

    private static byte[] derInteger(BigInteger value) {
        return derValue(0x02, value.toByteArray());
    }

    private static byte[] derUtcTime(Date value) {
        SimpleDateFormat format = new SimpleDateFormat("yyMMddHHmmss'Z'", Locale.US);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        return derValue(0x17, format.format(value).getBytes(StandardCharsets.US_ASCII));
    }

    private static byte[] derSequence(byte[]... values) {
        return derValue(0x30, concat(values));
    }

    private static byte[] derValue(int tag, byte[] value) {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        output.write(tag);
        int length = value.length;
        if (length < 128) {
            output.write(length);
        } else {
            int bytes = 0;
            int remaining = length;
            while (remaining > 0) { bytes++; remaining >>>= 8; }
            output.write(0x80 | bytes);
            for (int i = bytes - 1; i >= 0; i--) output.write((length >>> (8 * i)) & 0xFF);
        }
        output.write(value, 0, value.length);
        return output.toByteArray();
    }

    private static byte[] concat(byte[]... values) {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        for (byte[] value : values) output.write(value, 0, value.length);
        return output.toByteArray();
    }

    private byte[] encrypt(byte[] clear) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, storageKey());
        byte[] iv = cipher.getIV();
        byte[] encrypted = cipher.doFinal(clear);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(iv);
        out.write(encrypted);
        return out.toByteArray();
    }

    private byte[] decrypt(byte[] stored) throws Exception {
        if (stored.length < 13) throw new IllegalStateException("Encrypted Android TV identity is truncated.");
        byte[] iv = new byte[12];
        System.arraycopy(stored, 0, iv, 0, iv.length);
        byte[] encrypted = new byte[stored.length - iv.length];
        System.arraycopy(stored, iv.length, encrypted, 0, encrypted.length);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, storageKey(), new GCMParameterSpec(128, iv));
        return cipher.doFinal(encrypted);
    }

    private SecretKey storageKey() throws Exception {
        KeyStore androidKeyStore = KeyStore.getInstance("AndroidKeyStore");
        androidKeyStore.load(null);
        if (androidKeyStore.containsAlias(AES_ALIAS)) {
            return (SecretKey) androidKeyStore.getKey(AES_ALIAS, null);
        }
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(
            AES_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        ).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
            .build());
        return generator.generateKey();
    }

    private String serverAlias(String host) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(host.trim().toLowerCase(Locale.US).getBytes(StandardCharsets.UTF_8));
        StringBuilder out = new StringBuilder("tv-");
        for (byte value : digest) out.append(String.format(Locale.US, "%02x", value & 0xFF));
        return out.toString();
    }

    private byte[] readAll(File file) throws Exception {
        try (FileInputStream input = new FileInputStream(file);
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            return output.toByteArray();
        }
    }
}
