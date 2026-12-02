import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { fakeDevice } from '../helpers/device.js';
import { getWalkplayCurrentSlot } from '../../src/protocols/walkplay.js';
import {
  buildWalkplayFilterPacket,
  decodeWalkplayFilter
} from '../../src/protocols/walkplay-codec.js';

test('WalkPlay filter decoding preserves signed gain and filter metadata', () => {
  const response = new Uint8Array(34);
  response[4] = 3;
  response[27] = 0xE8;
  response[28] = 0x03;
  response[29] = 0x00;
  response[30] = 0x01;
  response[31] = 0x00;
  response[32] = 0xFD;
  response[33] = 2;

  assert.deepEqual(decodeWalkplayFilter(response), {
    filterIndex: 3, freq: 1000, q: 1, gain: -3, type: 'PK', disabled: false
  });
});

test('WalkPlay write encodes filter coefficients and the custom slot in a report', () => {
  const { reportId, packet } = buildWalkplayFilterPacket(
    2, { type: 'PK', freq: 1000, gain: -3, q: 1 }, 101
  );
  assert.equal(reportId, 0x4B);
  assert.equal(packet.length, 37);
  assert.deepEqual([...packet.slice(0, 7)], [1, 9, 0x18, 0, 2, 0, 0]);
  assert.deepEqual([...packet.slice(27, 37)], [0xE8, 3, 0, 1, 0, 0xFD, 2, 0, 101, 0]);
});

test('WalkPlay slot lookup reads firmware version, then returns the active slot', async () => {
  const device = fakeDevice('TANCHJIM-SPACE PRO');
  device.opened = true;
  device.onSend = (_reportId, packet) => {
    if (packet[1] === 0x0C) {
      device.emitInputReport([0x80, 0x0C, 3, 0x31, 0x2E, 0x30]);
    } else if (packet[1] === 0x09) {
      const response = new Uint8Array(36);
      response[0] = 0x80;
      response[1] = 0x09;
      response[35] = 101;
      device.emitInputReport(response);
    }
  };

  assert.equal(await getWalkplayCurrentSlot(device, { timeoutMs: 100 }), 101);
  assert.equal(device.version, 1);
  assert.equal(device.inputReportListeners.size, 0);
});
