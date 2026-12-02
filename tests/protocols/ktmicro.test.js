import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { fakeDevice } from '../helpers/device.js';
import { getKtmicroCurrentSlot } from '../../src/protocols/ktmicro.js';
import {
  buildKtmicroQPacket,
  buildKtmicroWritePacket,
  decodeKtmicroGainFrequency,
  decodeKtmicroQ
} from '../../src/protocols/ktmicro-codec.js';

test('KTMicro writes signed gain, frequency, Q and shelf type in protocol registers', () => {
  assert.deepEqual([...buildKtmicroWritePacket(0x26, 1000, -3)], [
    0x26, 0, 0, 0, 0x57, 0, 0xE2, 0xFF, 0xE8, 0x03
  ]);
  assert.deepEqual([...buildKtmicroQPacket(0x27, 1.25, 'HSQ')], [
    0x27, 0, 0, 0, 0x57, 0, 0xE2, 0x04, 4, 0
  ]);
});

test('KTMicro decoding handles signed gain, frequency, Q and shelf type', () => {
  assert.deepEqual(decodeKtmicroGainFrequency(
    new Uint8Array([0x26, 0, 0, 0, 0x52, 0, 0xE2, 0xFF, 0xE8, 0x03])
  ), { gain: -3, freq: 1000 });
  assert.deepEqual(decodeKtmicroQ(
    new Uint8Array([0x27, 0, 0, 0, 0x52, 0, 0xE2, 0x04, 4, 0])
  ), { q: 1.25, type: 'HSQ' });
});

test('KTMicro slot lookup matches the register and command before resolving', async () => {
  const device = fakeDevice('TANCHJIM-ONE DSP', { vendorId: 0x31B2 });
  device.opened = true;
  device.onSend = (_reportId, packet) => {
    if (packet[0] === 0x24 && packet[4] === 0x52) {
      device.emitInputReport([0x24, 0, 0, 0, 0x52, 0, 0x03, 0, 0, 0]);
    }
  };

  assert.equal(await getKtmicroCurrentSlot(device, { timeoutMs: 100 }), 3);
  assert.equal(device.inputReportListeners.size, 0);
});
