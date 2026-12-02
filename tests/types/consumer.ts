import {
  createClient,
  getSupportedDevices,
  isSupported,
  type DeviceConfig,
  type HidAccess
} from '../../src/index.js';

const config: DeviceConfig = {
  filters: [{ type: 'PK', freq: 1000, gain: -3, q: 1 }],
  globalGain: 0
};
const hid: HidAccess = {
  async requestDevice() { return []; },
  async getDevices() { return []; }
};
const client = createClient({ hid });
const devices = getSupportedDevices();
const supported: boolean = isSupported(hid);

async function exerciseClient() {
  const connected = await client.connect();
  if (!connected) return;
  const current = await client.readConfig();
  const result = await client.writeConfig(config, { verify: true, slot: connected.slots[0].id });
  await client.setEqEnabled(true, { slot: current.slot });
  await client.disconnect();
  return result.verified;
}

void devices;
void supported;
void exerciseClient;
