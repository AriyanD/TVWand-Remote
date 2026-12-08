package com.pulsecast.tvbridge;

import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** Small, bounded protobuf wire-format helper for the handful of Remote v2 messages used here. */
final class ProtoWire {
    private ProtoWire() { }

    static byte[] varintField(int number, long value) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        writeVarint(out, ((long) number << 3));
        writeVarint(out, value);
        return out.toByteArray();
    }

    static byte[] bytesField(int number, byte[] value) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        writeVarint(out, ((long) number << 3) | 2);
        writeVarint(out, value.length);
        out.write(value, 0, value.length);
        return out.toByteArray();
    }

    static byte[] stringField(int number, String value) {
        return bytesField(number, value.getBytes(StandardCharsets.UTF_8));
    }

    static byte[] messageField(int number, byte[] value) {
        return bytesField(number, value);
    }

    static byte[] concat(byte[]... parts) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (byte[] part : parts) {
            if (part != null && part.length > 0) out.write(part, 0, part.length);
        }
        return out.toByteArray();
    }

    static byte[] outer(int payloadField, byte[] payload) {
        return concat(
            varintField(1, 2),
            varintField(2, 200),
            messageField(payloadField, payload)
        );
    }

    static void writeVarint(ByteArrayOutputStream out, long value) {
        while ((value & ~0x7FL) != 0) {
            out.write((int) ((value & 0x7F) | 0x80));
            value >>>= 7;
        }
        out.write((int) value);
    }

    static void writeDelimited(java.io.OutputStream output, byte[] payload) throws IOException {
        ByteArrayOutputStream prefix = new ByteArrayOutputStream();
        writeVarint(prefix, payload.length);
        output.write(prefix.toByteArray());
        output.write(payload);
        output.flush();
    }

    static byte[] readDelimited(java.io.InputStream input) throws IOException {
        long length = readVarint(input);
        if (length < 0) return null;
        if (length > 1024 * 1024) throw new IOException("Remote v2 message is too large: " + length);
        byte[] body = new byte[(int) length];
        int offset = 0;
        while (offset < body.length) {
            int count = input.read(body, offset, body.length - offset);
            if (count < 0) throw new EOFException("TV closed the connection in the middle of a protobuf message.");
            offset += count;
        }
        return body;
    }

    private static long readVarint(java.io.InputStream input) throws IOException {
        long result = 0;
        int shift = 0;
        while (shift < 64) {
            int next = input.read();
            if (next < 0) {
                if (shift == 0) return -1;
                throw new EOFException("TV closed the connection during a protobuf length prefix.");
            }
            result |= (long) (next & 0x7F) << shift;
            if ((next & 0x80) == 0) return result;
            shift += 7;
        }
        throw new IOException("Invalid protobuf varint length.");
    }

    static List<Field> fields(byte[] message) throws IOException {
        Reader reader = new Reader(message);
        List<Field> result = new ArrayList<>();
        Field field;
        while ((field = reader.next()) != null) result.add(field);
        return result;
    }

    static long firstVarint(byte[] message, int wanted, long fallback) throws IOException {
        for (Field field : fields(message)) {
            if (field.number == wanted && field.wireType == 0) return field.value;
        }
        return fallback;
    }

    static byte[] firstBytes(byte[] message, int wanted) throws IOException {
        for (Field field : fields(message)) {
            if (field.number == wanted && field.wireType == 2) return field.bytes;
        }
        return null;
    }

    static String firstString(byte[] message, int wanted, String fallback) throws IOException {
        byte[] value = firstBytes(message, wanted);
        return value == null ? fallback : new String(value, StandardCharsets.UTF_8);
    }

    static final class Field {
        final int number;
        final int wireType;
        final long value;
        final byte[] bytes;

        Field(int number, int wireType, long value, byte[] bytes) {
            this.number = number;
            this.wireType = wireType;
            this.value = value;
            this.bytes = bytes;
        }
    }

    static final class Reader {
        private final byte[] data;
        private int offset;

        Reader(byte[] data) {
            this.data = data == null ? new byte[0] : data;
        }

        Field next() throws IOException {
            if (offset >= data.length) return null;
            long tag = readVarint();
            if (tag == 0) throw new IOException("Invalid protobuf field tag.");
            int number = (int) (tag >>> 3);
            int wireType = (int) (tag & 7);
            if (number <= 0) throw new IOException("Invalid protobuf field number.");
            if (wireType == 0) return new Field(number, wireType, readVarint(), null);
            if (wireType == 2) {
                long length = readVarint();
                if (length < 0 || length > data.length - offset) throw new IOException("Invalid protobuf field length.");
                byte[] bytes = new byte[(int) length];
                System.arraycopy(data, offset, bytes, 0, (int) length);
                offset += (int) length;
                return new Field(number, wireType, 0, bytes);
            }
            if (wireType == 1) {
                require(8);
                offset += 8;
                return new Field(number, wireType, 0, null);
            }
            if (wireType == 5) {
                require(4);
                offset += 4;
                return new Field(number, wireType, 0, null);
            }
            throw new IOException("Unsupported protobuf wire type " + wireType);
        }

        private long readVarint() throws IOException {
            long result = 0;
            int shift = 0;
            while (shift < 64) {
                if (offset >= data.length) throw new EOFException("Unexpected end of protobuf message.");
                int next = data[offset++] & 0xFF;
                result |= (long) (next & 0x7F) << shift;
                if ((next & 0x80) == 0) return result;
                shift += 7;
            }
            throw new IOException("Invalid protobuf varint.");
        }

        private void require(int count) throws IOException {
            if (offset + count > data.length) throw new EOFException("Truncated protobuf field.");
        }
    }
}
