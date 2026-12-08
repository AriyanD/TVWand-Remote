package com.pulsecast.tvbridge;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.security.cert.X509Certificate;

import org.junit.Test;

public class AndroidTvIdentityTest {
    @Test
    public void generatedClientCertificateIsValidAndSelfSigned() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        KeyPair pair = generator.generateKeyPair();

        X509Certificate certificate = AndroidTvIdentity.createCertificate(pair);
        certificate.checkValidity();
        certificate.verify(pair.getPublic());

        assertEquals("CN=PulseCast Remote", certificate.getSubjectX500Principal().getName());
        assertArrayEquals(pair.getPublic().getEncoded(), certificate.getPublicKey().getEncoded());
        assertEquals("SHA256withRSA", certificate.getSigAlgName());
    }
}
