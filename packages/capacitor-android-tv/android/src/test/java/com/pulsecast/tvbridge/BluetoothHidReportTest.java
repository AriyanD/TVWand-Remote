package com.pulsecast.tvbridge;

import android.bluetooth.BluetoothHidDevice;

import org.junit.Test;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;

public class BluetoothHidReportTest {
    @Test
    public void reportModeKeepsMouseReportIdAndWheelByte() {
        byte[] mouse = new byte[] {1, 12, -8, 2};
        BluetoothHidPlugin.HidInputReport report = BluetoothHidPlugin.formatInputReport(
            3, mouse, BluetoothHidDevice.PROTOCOL_REPORT_MODE);

        assertEquals(3, report.reportId);
        assertArrayEquals(mouse, report.payload);
    }

    @Test
    public void bootModeUsesStandardThreeByteMouseReportWithoutReportId() {
        byte[] mouse = new byte[] {1, 12, -8, 2};
        BluetoothHidPlugin.HidInputReport report = BluetoothHidPlugin.formatInputReport(
            3, mouse, BluetoothHidDevice.PROTOCOL_BOOT_MODE);

        assertEquals(0, report.reportId);
        assertArrayEquals(new byte[] {1, 12, -8}, report.payload);
    }

    @Test
    public void bootModeUsesZeroReportIdForKeyboard() {
        byte[] keyboard = new byte[] {2, 0, 4, 0, 0, 0, 0, 0};
        BluetoothHidPlugin.HidInputReport report = BluetoothHidPlugin.formatInputReport(
            1, keyboard, BluetoothHidDevice.PROTOCOL_BOOT_MODE);

        assertEquals(0, report.reportId);
        assertArrayEquals(keyboard, report.payload);
    }

    @Test
    public void bootModeRejectsNonBootReports() {
        assertThrows(IllegalStateException.class, () -> BluetoothHidPlugin.formatInputReport(
            2, new byte[] {0, 0}, BluetoothHidDevice.PROTOCOL_BOOT_MODE));
    }
}
