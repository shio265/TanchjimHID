const walkplayVendorIds = [
  0x0104, 0x011B, 0x011D, 0x0661, 0x0663, 0x0666, 0x0762, 0x0909,
  0x0D8C, 0x2FC6, 0x3302, 0x34BE, 0x35D8, 0x36A7, 0x373B, 0x60C1,
  0x60E1, 0xB445, 0xB44D
];

const walkplay = (model, options) => ({
  model,
  manufacturer: 'Tanchjim',
  protocol: 'walkplay',
  vendorIds: walkplayVendorIds,
  maxFilters: options.maxFilters,
  minGain: -10,
  maxGain: 10,
  minQ: 0.1,
  maxQ: options.maxQ ?? 10,
  minFreq: 20,
  maxFreq: 20000,
  filterTypes: ['PK'],
  supportsManualGlobalGain: true,
  deviceHandlesPregain: false,
  disabledPresetId: 0,
  availableSlot: 101
});

const ktmicro = (model, supportsManualGlobalGain) => ({
  model,
  manufacturer: 'Tanchjim',
  protocol: 'ktmicro',
  vendorIds: [0x31B2],
  maxFilters: 5,
  minGain: -10,
  maxGain: 10,
  minQ: 0.1,
  maxQ: 5,
  minFreq: 20,
  maxFreq: 20000,
  filterTypes: ['PK', 'LSQ', 'HSQ'],
  supportsManualGlobalGain,
  deviceHandlesPregain: !supportsManualGlobalGain,
  disabledPresetId: 0x02,
  availableSlot: 0x03
});

const entries = [
  walkplay('TANCHJIM-SPACE PRO', { maxFilters: 10 }),
  walkplay('TANCHJIM-OLA II DSP', { maxFilters: 8, maxQ: 5 }),
  walkplay('TANCHJIM-STARGATE II', { maxFilters: 8 }),
  ktmicro('TANCHJIM-ONE DSP', false),
  ktmicro('TANCHJIM BUNNY DSP', true),
  ktmicro('TANCHJIM FISSION', true)
];

const normalizeProductName = name => String(name || '').trim().replace(/\s+/g, ' ').toUpperCase();
const aliases = new Map([
  ['TANCHJIM-FISSION DSP', 'TANCHJIM FISSION'],
  ['TANCHJIM STARGATE II', 'TANCHJIM-STARGATE II']
]);

const byName = new Map();
for (const entry of entries) {
  byName.set(normalizeProductName(entry.model), entry);
}
for (const [alias, canonical] of aliases) {
  byName.set(normalizeProductName(alias), byName.get(normalizeProductName(canonical)));
}

export const TANCHJIM_DEVICES = Object.freeze(entries.map(entry => Object.freeze({
  ...entry,
  vendorIds: Object.freeze([...entry.vendorIds]),
  filterTypes: Object.freeze([...entry.filterTypes])
})));

export const TANCHJIM_VENDOR_IDS = Object.freeze([...new Set(entries.flatMap(entry => entry.vendorIds))]);

export function findDeviceProfile(productName, vendorId) {
  const profile = byName.get(normalizeProductName(productName));
  if (!profile || !profile.vendorIds.includes(vendorId)) return null;
  return profile;
}
