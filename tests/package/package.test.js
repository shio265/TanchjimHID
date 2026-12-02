import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createClient, getSupportedDevices, isSupported } from '../../src/index.js';

const root = new URL('../../', import.meta.url);

test('package manifest exposes an ESM browser package with declarations', async () => {
  const manifest = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
  assert.equal(manifest.name, '@shio265/tanchjim-hid');
  assert.equal(manifest.type, 'module');
  assert.equal(manifest.main, './dist/index.js');
  assert.equal(manifest.types, './src/index.d.ts');
  assert.equal(manifest.publishConfig.registry, 'https://npm.pkg.github.com');
  assert.ok(manifest.files.includes('dist'));
  assert.ok(manifest.files.includes('src'));
});

test('public entry lists only Tanchjim USB HID models and their protocol metadata', () => {
  const devices = getSupportedDevices();
  assert.deepEqual(devices.map(({ model, protocol }) => [model, protocol]), [
    ['TANCHJIM-SPACE PRO', 'walkplay'],
    ['TANCHJIM-OLA II DSP', 'walkplay'],
    ['TANCHJIM-STARGATE II', 'walkplay'],
    ['TANCHJIM-ONE DSP', 'ktmicro'],
    ['TANCHJIM BUNNY DSP', 'ktmicro'],
    ['TANCHJIM FISSION', 'ktmicro']
  ]);
  assert.ok(devices.every(device => device.manufacturer === 'Tanchjim'));
});

test('supports injected HID transport and reports unavailable WebHID explicitly', async () => {
  const client = createClient({
    hid: { async requestDevice() { return []; } }
  });
  assert.equal(isSupported({ requestDevice() {}, getDevices() {} }), true);
  assert.equal(isSupported({ requestDevice() {} }), false);
  assert.equal(client.connected, false);
  await assert.rejects(client.connect(), error => error.code === 'UNSUPPORTED_ENVIRONMENT');
});
