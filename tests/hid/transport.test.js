import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { fakeDevice } from '../helpers/device.js';
import { requestReport } from '../../src/hid/transport.js';

test('registers before sending and matches a bounded DataView payload', async () => {
  const device = fakeDevice('TANCHJIM-SPACE PRO');
  device.opened = true;
  device.onSend = () => {
    assert.equal(device.inputReportListeners.size, 1);
    device.emitInputReport(new DataView(new Uint8Array([0x80, 0x09, 1]).buffer));
    const buffer = new Uint8Array([0xAA, 0xAA, 0x80, 0x0F, 7, 0xBB]);
    device.emitInputReport(new DataView(buffer.buffer, 2, 3));
  };

  const result = await requestReport(
    device, 0x4B, new Uint8Array([0x80, 0x0F]),
    data => data[0] === 0x80 && data[1] === 0x0F, 'WalkPlay'
  );
  assert.deepEqual([...result], [0x80, 0x0F, 7]);
  assert.equal(device.inputReportListeners.size, 0);
});

test('ignores unrelated replies and removes the listener after timeout', async () => {
  const device = fakeDevice('TANCHJIM-SPACE PRO');
  device.opened = true;
  device.onSend = () => device.emitInputReport([0, 0, 0]);

  await assert.rejects(
    requestReport(device, 0x4B, [0x80, 0x0F], data => data[0] === 0x80, 'WalkPlay', 10),
    error => error.code === 'TIMEOUT'
  );
  assert.equal(device.inputReportListeners.size, 0);
});

test('wraps synchronous and asynchronous send failures without leaking listeners', async () => {
  for (const asynchronous of [false, true]) {
    const device = fakeDevice('TANCHJIM-SPACE PRO');
    device.opened = true;
    const cause = new Error('Send failed');
    if (asynchronous) {
      device.onSend = () => Promise.reject(cause);
    } else {
      device.sendReport = () => { throw cause; };
    }

    await assert.rejects(
      requestReport(device, 0x4B, [0x80, 0x0F], () => true, 'WalkPlay'),
      error => error.code === 'IO_ERROR' && error.cause === cause
    );
    assert.equal(device.inputReportListeners.size, 0);
  }
});
