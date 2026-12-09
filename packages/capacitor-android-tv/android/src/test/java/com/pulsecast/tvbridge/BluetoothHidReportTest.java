package com.pulsecast.tvbridge;

import android.bluetooth.BluetoothHidDevice;

import org.junit.Test;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;

public class BluetoothHidReportTest {
    @Test
    public void reportModeUsesStandardThreeByteMouseReport() {
        byte[] mouse = new byte[] {1, 12, -8};
        BluetoothHidPlugin.HidInputReport report = BluetoothHidPlugin.formatInputReport(
            3, mouse, BluetoothHidDevice.PROTOCOL_REPORT_MODE);

        assertEquals(3, report.reportId);
        assertArrayEquals(mouse, report.payload);
    }

    @Test
    public void bootModeUsesStandardThreeByteMouseReportWithoutReportId() {
        byte[] mouse = new byte[] {1, 12, -8};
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
    public void inputSourceDoesNotSendAnUnrelatedConsumerUsage() {
        // 0x01A2 is AL Select Task Application, not TV Input/Source.
        assertEquals(0, BluetoothHidPlugin.consumerUsage("input"));
    }

    @Test
    public void standardConsumerButtonsUseTheirDefinedUsageIds() {
        assertEquals(0x00E9, BluetoothHidPlugin.consumerUsage("volume_up"));
        assertEquals(0x00EA, BluetoothHidPlugin.consumerUsage("volume_down"));
        assertEquals(0x00E2, BluetoothHidPlugin.consumerUsage("mute"));
        assertEquals(0x009C, BluetoothHidPlugin.consumerUsage("channel_up"));
        assertEquals(0x009D, BluetoothHidPlugin.consumerUsage("channel_down"));
        assertEquals(0x00CD, BluetoothHidPlugin.consumerUsage("play_pause"));
        assertEquals(0x00B4, BluetoothHidPlugin.consumerUsage("rewind"));
        assertEquals(0x00B3, BluetoothHidPlugin.consumerUsage("fast_forward"));
        assertEquals(0x00CF, BluetoothHidPlugin.consumerUsage("voice"));
        assertEquals(0, BluetoothHidPlugin.consumerUsage("back"));
        assertEquals(0x0223, BluetoothHidPlugin.consumerUsage("home"));
        assertEquals(0x0225, BluetoothHidPlugin.consumerUsage("forward"));
        assertEquals(0x0040, BluetoothHidPlugin.consumerUsage("menu"));
    }

    @Test
    public void consumerControlsUseUsageTypeAppropriateReports() {
        assertEquals(5, BluetoothHidPlugin.consumerReportId(0x00E2));
        assertEquals(5, BluetoothHidPlugin.consumerReportId(0x00E9));
        assertEquals(5, BluetoothHidPlugin.consumerReportId(0x009C));
        assertEquals(5, BluetoothHidPlugin.consumerReportId(0x00CD));
        assertEquals(5, BluetoothHidPlugin.consumerReportId(0x0040));
        assertEquals(2, BluetoothHidPlugin.consumerReportId(0x009A));
        assertEquals(2, BluetoothHidPlugin.consumerReportId(0x0223));
        assertEquals(2, BluetoothHidPlugin.consumerReportId(0x0223));
        assertEquals(2, BluetoothHidPlugin.consumerReportId(0x0224));
        assertEquals(2, BluetoothHidPlugin.consumerReportId(0x0225));
        assertEquals(0, BluetoothHidPlugin.consumerReportId(0x01A2));
        assertEquals(-1, BluetoothHidPlugin.consumerButtonBit(0x0224));
    }

    @Test
    public void navigationUsesStandardKeyboardUsageIds() {
        assertEquals(0x52, BluetoothHidPlugin.keyboardUsage("up"));
        assertEquals(0x51, BluetoothHidPlugin.keyboardUsage("down"));
        assertEquals(0x50, BluetoothHidPlugin.keyboardUsage("left"));
        assertEquals(0x4F, BluetoothHidPlugin.keyboardUsage("right"));
        assertEquals(0x28, BluetoothHidPlugin.keyboardUsage("ok"));
        assertEquals(0x29, BluetoothHidPlugin.keyboardUsage("back"));
        assertEquals(0, BluetoothHidPlugin.keyboardUsage("home"));
        assertEquals(0, BluetoothHidPlugin.keyboardUsage("menu"));
    }

    @Test
    public void bootModeRejectsNonBootReports() {
        assertThrows(IllegalStateException.class, () -> BluetoothHidPlugin.formatInputReport(
            2, new byte[] {0, 0}, BluetoothHidDevice.PROTOCOL_BOOT_MODE));
    }
}
