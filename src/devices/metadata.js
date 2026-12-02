import { TANCHJIM_DEVICES } from '../config/registry.js';

function describe(profile) {
  const limits = {
    maxFilters: profile.maxFilters,
    minGain: profile.minGain,
    maxGain: profile.maxGain,
    minQ: profile.minQ,
    maxQ: profile.maxQ,
    minFreq: profile.minFreq,
    maxFreq: profile.maxFreq,
    filterTypes: [...profile.filterTypes],
    supportsManualGlobalGain: profile.supportsManualGlobalGain
  };

  return {
    model: profile.model,
    manufacturer: profile.manufacturer,
    protocol: profile.protocol,
    vendorIds: [...profile.vendorIds],
    slots: [{ id: profile.availableSlot, name: 'Custom EQ' }],
    limits,
    capabilities: {
      supportsRead: true,
      supportsEqToggle: true,
      supportsManualGlobalGain: profile.supportsManualGlobalGain
    }
  };
}

export function describeDevice(profile, rawDevice) {
  return Object.freeze({
    ...describe(profile),
    vendorId: rawDevice.vendorId,
    productId: rawDevice.productId
  });
}

export function getSupportedDevices() {
  return TANCHJIM_DEVICES.map(describe);
}
