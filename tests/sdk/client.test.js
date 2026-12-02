import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { createClient } from '../../src/index.js';
import { fakeDevice, fakeHid } from '../helpers/device.js';

test('connects from the HID picker without sending reports and closes cleanly', async () => {
  const rawDevice = fakeDevice('TANCHJIM-ONE DSP', { vendorId: 0x31B2 });
  const hid = fakeHid(rawDevice);
  const client = createClient({ hid });

  const info = await client.connect();
  assert.equal(hid.requests, 1);
  assert.ok(hid.lastRequest.filters.some(filter => filter.vendorId === 0x31B2));
  assert.equal(info.model, 'TANCHJIM-ONE DSP');
  assert.equal(info.protocol, 'ktmicro');
  assert.equal(client.connected, true);
  assert.equal(rawDevice.reports.length, 0);

  await client.disconnect();
  assert.equal(client.connected, false);
  assert.equal(client.device, null);
  assert.equal(rawDevice.opened, false);
});

test('cancelled and unsupported selections do not open HID devices', async () => {
  const selected = fakeDevice('TANCHJIM-ONE DSP', { vendorId: 0x31B2 });
  const cancelledClient = createClient({ hid: fakeHid(selected, []) });
  assert.equal(await cancelledClient.connect(), null);
  assert.equal(selected.opens, 0);

  const unsupported = fakeDevice('Unknown Product', { vendorId: 0x31B2 });
  const unsupportedClient = createClient({ hid: fakeHid(unsupported) });
  await assert.rejects(
    unsupportedClient.connect(),
    error => error.code === 'UNSUPPORTED_DEVICE'
  );
  assert.equal(unsupported.opens, 0);
});

test('rejects unsupported filters before writing any HID reports', async () => {
  const rawDevice = fakeDevice('TANCHJIM-SPACE PRO');
  const client = createClient({ hid: fakeHid(rawDevice) });
  await client.connect();

  await assert.rejects(
    client.writeConfig({ filters: [{ type: 'LSQ', freq: 100, gain: 2, q: 1 }] }),
    error => error.code === 'INVALID_CONFIG'
  );
  await assert.rejects(
    client.writeConfig({ filters: [{ type: 'PK', freq: 100, gain: 2, q: 1 }] }, { slot: 255 }),
    error => error.code === 'INVALID_CONFIG'
  );
  assert.equal(rawDevice.reports.length, 0);
  await client.disconnect();
});

test('serialized calls reject while disconnected and recover after errors', async () => {
  const rawDevice = fakeDevice('TANCHJIM-ONE DSP', { vendorId: 0x31B2 });
  const client = createClient({ hid: fakeHid(rawDevice) });
  await assert.rejects(client.getCurrentSlot(), error => error.code === 'NOT_CONNECTED');

  await client.connect();
  await assert.rejects(
    client.writeConfig({ filters: [{ type: 'PK', freq: 1000, gain: 100, q: 1 }] }),
    error => error.code === 'INVALID_CONFIG'
  );
  assert.equal(rawDevice.inputReportListeners.size, 0);
  await client.disconnect();
});
