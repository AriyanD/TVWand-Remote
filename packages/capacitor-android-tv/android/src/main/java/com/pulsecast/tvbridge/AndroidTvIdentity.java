package com.pulsecast.tvbridge;

import android.content.Context;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import org.bouncycastle.asn1.x500.X500Name;
import org.bouncycastle.cert.X509CertificateHolder;
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter;
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder;
import org.bouncycastle.operator.ContentSigner;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;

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
import java.security.cert.X509Certificate;
import java.util.Date;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Persists the Remote v2 client identity and each paired TV certificate.
 * On Android 6+ the PKCS12 payload is encrypted with an AES key held by Android Keystore.
 * Android 5.1 falls back to the app-private files directory, which is still sandboxed.
 */
final class AndroidTvIdentity {
    private static final String KEY_ALIAS = "pulsecast.remote.v2.identity";
    private static final String CLIENT_ALIAS = "pulsecast-client";
    private static final char[] STORE_PASSWORD = "PulseCastRemoteIdentityV1".toCharArray();
    private static final String FILE_NAME = "pulsecast-android-tv-identity.bin";
    private static final String AES_ALIAS = "pulsecast-remote-v2-storage";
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

    private X509Certificate createCertificate(KeyPair pair) throws Exception {
        long now = System.currentTimeMillis();
        X500Name subject = new X500Name("CN=PulseCast Remote");
        BigInteger serial = new BigInteger(96, new SecureRandom()).abs().add(BigInteger.ONE);
        JcaX509v3CertificateBuilder builder = new JcaX509v3CertificateBuilder(
            subject,
            serial,
            new Date(now - 24L * 60L * 60L * 1000L),
            new Date(now + 10L * 365L * 24L * 60L * 60L * 1000L),
            subject,
            pair.getPublic()
        );
        ContentSigner signer = new JcaContentSignerBuilder("SHA256withRSA").build(pair.getPrivate());
        X509CertificateHolder holder = builder.build(signer);
        return new JcaX509CertificateConverter().getCertificate(holder);
    }

    private byte[] encrypt(byte[] clear) throws Exception {
        SecretKey key = storageKey();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key);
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
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(host.trim().toLowerCase().getBytes(StandardCharsets.UTF_8));
        StringBuilder out = new StringBuilder("tv-");
        for (byte value : digest) out.append(String.format("%02x", value & 0xFF));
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
