package com.pulsecast.tvbridge;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.fail;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;

import org.junit.Test;

public class ProtoWireTest {
    @Test
    public void delimitedFrameRoundTripsPayloadsLongerThanOneByteLength() throws Exception {
        String text = new String(new char[300]).replace('\0', 'x');
        byte[] payload = ProtoWire.concat(
            ProtoWire.stringField(1, text),
            ProtoWire.varintField(2, 200)
        );

        ByteArrayOutputStream framed = new ByteArrayOutputStream();
        ProtoWire.writeDelimited(framed, payload);
        byte[] decoded = ProtoWire.readDelimited(new ByteArrayInputStream(framed.toByteArray()));

        assertArrayEquals(payload, decoded);
        assertEquals(text, ProtoWire.firstString(decoded, 1, null));
        assertEquals(200, ProtoWire.firstVarint(decoded, 2, -1));
    }

    @Test
    public void outerMessageContainsProtocolVersionStatusAndPayload() throws Exception {
        byte[] outer = ProtoWire.outer(10, ProtoWire.varintField(1, 23));

        assertEquals(2, ProtoWire.firstVarint(outer, 1, -1));
        assertEquals(200, ProtoWire.firstVarint(outer, 2, -1));
        byte[] payload = ProtoWire.firstBytes(outer, 10);
        assertNotNull(payload);
        assertEquals(23, ProtoWire.firstVarint(payload, 1, -1));
    }

    @Test
    public void rejectsUntrustedOversizedFrames() throws Exception {
        ByteArrayOutputStream framed = new ByteArrayOutputStream();
        ProtoWire.writeVarint(framed, 1024L * 1024L + 1L);
        try {
            ProtoWire.readDelimited(new ByteArrayInputStream(framed.toByteArray()));
            fail("Expected an IOException for an oversized frame");
        } catch (IOException expected) {
            assertEquals(true, expected.getMessage().contains("too large"));
        }
    }

    @Test
    public void rejectsTruncatedFrameBodies() throws Exception {
        ByteArrayOutputStream framed = new ByteArrayOutputStream();
        ProtoWire.writeVarint(framed, 4);
        framed.write(new byte[]{1, 2});
        try {
            ProtoWire.readDelimited(new ByteArrayInputStream(framed.toByteArray()));
            fail("Expected an EOFException for a truncated frame");
        } catch (EOFException expected) {
            assertEquals(true, expected.getMessage().contains("middle"));
        }
    }
}
