import { TanchjimHidError, fail } from '../errors.js';
import { describeDevice } from '../devices/metadata.js';
import { findDeviceProfile, TANCHJIM_VENDOR_IDS } from '../config/registry.js';
import { isSupported } from '../hid/transport.js';
import {
  getWalkplayCurrentSlot,
  readWalkplayConfig,
  setWalkplayEqEnabled,
  writeWalkplayConfig
} from '../protocols/walkplay.js';
import {
  getKtmicroCurrentSlot,
  readKtmicroConfig,
  setKtmicroEqEnabled,
  writeKtmicroConfig
} from '../protocols/ktmicro.js';

const isCancellation = error => error?.name === 'NotFoundError' || error?.name === 'AbortError';

function normalizeConfig(profile, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !Array.isArray(input.filters)) {
    fail('INVALID_CONFIG', 'Configuration must include a filters array.');
  }
  if (input.filters.length > profile.maxFilters) {
    fail('INVALID_CONFIG', `This device supports at most ${profile.maxFilters} filters.`);
  }

  const filters = [];
  for (let index = 0; index < profile.maxFilters; index++) {
    const filter = input.filters[index] ?? { freq: 1000, gain: 0, q: 1, type: 'PK' };
    if (!filter || typeof filter !== 'object' || Array.isArray(filter)) {
      fail('INVALID_CONFIG', `Filter ${index + 1} must be an object.`);
    }
    if (filter.disabled !== undefined && typeof filter.disabled !== 'boolean') {
      fail('INVALID_CONFIG', `Filter ${index + 1} disabled must be a boolean.`);
    }
    const type = filter.type ?? 'PK';
    const normalized = {
      freq: filter.disabled ? 1000 : (filter.freq ?? 1000),
      gain: filter.disabled ? 0 : (filter.gain ?? 0),
      q: filter.disabled ? 1 : (filter.q ?? 1),
      type,
      ...(filter.disabled === true ? { disabled: true } : {})
    };

    if (!profile.filterTypes.includes(type)) {
      fail('INVALID_CONFIG', `${type} filters are not supported by ${profile.model}.`);
    }
    if (!Number.isFinite(normalized.freq) || normalized.freq < profile.minFreq || normalized.freq > profile.maxFreq) {
      fail('INVALID_CONFIG', `Filter ${index + 1} frequency must be ${profile.minFreq}–${profile.maxFreq} Hz.`);
    }
    if (!Number.isFinite(normalized.gain) || normalized.gain < profile.minGain || normalized.gain > profile.maxGain) {
      fail('INVALID_CONFIG', `Filter ${index + 1} gain must be ${profile.minGain}–${profile.maxGain} dB.`);
    }
    if (!Number.isFinite(normalized.q) || normalized.q < profile.minQ || normalized.q > profile.maxQ) {
      fail('INVALID_CONFIG', `Filter ${index + 1} Q must be ${profile.minQ}–${profile.maxQ}.`);
    }
    filters.push(normalized);
  }

  const globalGain = input.globalGain ?? 0;
  if (!Number.isFinite(globalGain) || globalGain < -127 || globalGain > 127) {
    fail('INVALID_CONFIG', 'Global gain must be between -127 and 127 dB.');
  }
  if (!profile.supportsManualGlobalGain && globalGain !== 0) {
    fail('UNSUPPORTED_OPERATION', `${profile.model} does not support manual global gain.`);
  }
  return { filters, globalGain };
}

function equalReadback(expected, actual, globalGain) {
  if (Math.round(actual.globalGain) !== Math.round(globalGain) || expected.length !== actual.filters.length) return false;
  return expected.every((filter, index) => {
    const received = actual.filters[index];
    if (filter.disabled) return received?.disabled === true;
    return received &&
      filter.type === received.type &&
      Math.abs(filter.freq - received.freq) <= 1 &&
      Math.abs(filter.gain - received.gain) <= 0.02 &&
      Math.abs(filter.q - received.q) <= 0.02;
  });
}

function selectedSlot(value, profile) {
  const slot = value ?? profile.availableSlot;
  if (slot !== profile.availableSlot) {
    fail('INVALID_CONFIG', `Only the Custom EQ slot (${profile.availableSlot}) is writable on ${profile.model}.`);
  }
  return slot;
}

export function createClient(options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    fail('INVALID_CONFIG', 'Client options must be an object.');
  }
  const { hid, requestTimeoutMs = 1000 } = options;
  if (!Number.isInteger(requestTimeoutMs) || requestTimeoutMs < 1) {
    fail('INVALID_CONFIG', 'requestTimeoutMs must be a positive integer.');
  }

  let active = null;
  let info = null;
  let connecting = false;
  let pending = 0;
  let queue = Promise.resolve();
  let removeDisconnectListener = () => {};

  const access = () => hid ?? globalThis.navigator?.hid;
  const context = () => ({ timeoutMs: requestTimeoutMs });

  function clearConnection() {
    removeDisconnectListener();
    removeDisconnectListener = () => {};
    active = null;
    info = null;
  }

  function enqueue(name, action) {
    if (connecting) return Promise.reject(new TanchjimHidError('BUSY', 'Device connection is still in progress.'));
    pending++;
    const task = queue.then(async () => {
      if (!active) fail('NOT_CONNECTED', 'Connect a Tanchjim device first.');
      return action(active, info);
    });
    queue = task.catch(() => {});
    return task.finally(() => { pending--; });
  }

  const client = {
    get connected() { return active !== null; },
    get device() { return info; },

    async connect() {
      if (connecting || pending > 0) throw new TanchjimHidError('BUSY', 'Another device operation is in progress.');
      if (active) return info;
      const hidAccess = access();
      if (!hid && globalThis.isSecureContext === false) {
        throw new TanchjimHidError('INSECURE_CONTEXT', 'WebHID requires HTTPS or localhost.');
      }
      if (!isSupported(hidAccess)) {
        throw new TanchjimHidError('UNSUPPORTED_ENVIRONMENT', 'WebHID is unavailable in this browser.');
      }

      connecting = true;
      try {
        const selected = await hidAccess.requestDevice({
          filters: TANCHJIM_VENDOR_IDS.map(vendorId => ({ vendorId }))
        });
        if (!selected?.length) return null;
        const rawDevice = selected[0];
        const profile = findDeviceProfile(rawDevice.productName, rawDevice.vendorId);
        if (!profile) {
          throw new TanchjimHidError(
            'UNSUPPORTED_DEVICE',
            `Unsupported Tanchjim HID product: ${rawDevice.productName || 'unknown model'}.`
          );
        }
        if (!rawDevice.opened) await rawDevice.open();

        active = { rawDevice, profile, context: context() };
        info = describeDevice(profile, rawDevice);
        const onDisconnect = event => {
          if (event.device === active?.rawDevice) clearConnection();
        };
        hidAccess.addEventListener?.('disconnect', onDisconnect);
        removeDisconnectListener = () => hidAccess.removeEventListener?.('disconnect', onDisconnect);
        return info;
      } catch (cause) {
        if (isCancellation(cause)) return null;
        if (cause instanceof TanchjimHidError) throw cause;
        throw new TanchjimHidError('CONNECTION_FAILED', cause?.message ?? 'Could not connect to the Tanchjim device.', { cause });
      } finally {
        connecting = false;
      }
    },

    disconnect() {
      if (connecting) return Promise.reject(new TanchjimHidError('BUSY', 'Device connection is still in progress.'));
      pending++;
      const task = queue.then(async () => {
        if (!active) return;
        const rawDevice = active.rawDevice;
        try {
          if (rawDevice.opened) await rawDevice.close();
        } catch (cause) {
          throw new TanchjimHidError('IO_ERROR', 'Could not close the USB HID device.', { cause });
        } finally {
          clearConnection();
        }
      });
      queue = task.catch(() => {});
      return task.finally(() => { pending--; });
    },

    getCurrentSlot() {
      return enqueue('getCurrentSlot', ({ rawDevice, profile, context: operationContext }) =>
        profile.protocol === 'walkplay'
          ? getWalkplayCurrentSlot(rawDevice, operationContext)
          : getKtmicroCurrentSlot(rawDevice, operationContext));
    },

    readConfig() {
      return enqueue('readConfig', async ({ rawDevice, profile, context: operationContext }) => {
        const slot = profile.protocol === 'walkplay'
          ? await getWalkplayCurrentSlot(rawDevice, operationContext)
          : await getKtmicroCurrentSlot(rawDevice, operationContext);
        const config = profile.protocol === 'walkplay'
          ? await readWalkplayConfig(rawDevice, profile, operationContext)
          : await readKtmicroConfig(rawDevice, profile, operationContext);
        return { ...config, slot };
      });
    },

    writeConfig(input, options = {}) {
      let config;
      let snapshot;
      if (!options || typeof options !== 'object' || Array.isArray(options)) {
        return Promise.reject(new TanchjimHidError('INVALID_CONFIG', 'Write options must be an object.'));
      }
      if (options.verify !== undefined && typeof options.verify !== 'boolean') {
        return Promise.reject(new TanchjimHidError('INVALID_CONFIG', 'verify must be a boolean.'));
      }
      try {
        options = { ...options };
      } catch (cause) {
        return Promise.reject(new TanchjimHidError('INVALID_CONFIG', 'Write options could not be copied.', { cause }));
      }
      try {
        snapshot = structuredClone(input);
      } catch (cause) {
        return Promise.reject(new TanchjimHidError('INVALID_CONFIG', 'Configuration must be plain serializable data.', { cause }));
      }

      return enqueue('writeConfig', async ({ rawDevice, profile, context: operationContext }) => {
        config = normalizeConfig(profile, snapshot);
        const targetSlot = selectedSlot(options.slot, profile);

        if (profile.protocol === 'walkplay') {
          await writeWalkplayConfig(rawDevice, profile, operationContext, targetSlot, config.globalGain, config.filters);
        } else {
          await writeKtmicroConfig(rawDevice, profile, operationContext, targetSlot, config.globalGain, config.filters);
        }

        let verified = false;
        if (options.verify === true) {
          const actual = profile.protocol === 'walkplay'
            ? await readWalkplayConfig(rawDevice, profile, operationContext)
            : await readKtmicroConfig(rawDevice, profile, operationContext);
          if (!equalReadback(config.filters, actual, config.globalGain)) {
            throw new TanchjimHidError('VERIFICATION_FAILED', 'Device read-back does not match the written EQ configuration.');
          }
          verified = true;
        }
        return {
          filtersWritten: profile.maxFilters,
          slot: targetSlot,
          globalGainApplied: profile.supportsManualGlobalGain,
          verified
        };
      });
    },

    setEqEnabled(enabled, options = {}) {
      if (!options || typeof options !== 'object' || Array.isArray(options)) {
        return Promise.reject(new TanchjimHidError('INVALID_CONFIG', 'EQ options must be an object.'));
      }
      return enqueue('setEqEnabled', async ({ rawDevice, profile, context: operationContext }) => {
        if (typeof enabled !== 'boolean') fail('INVALID_CONFIG', 'enabled must be a boolean.');
        const slot = selectedSlot(options.slot, profile);
        if (profile.protocol === 'walkplay') {
          await setWalkplayEqEnabled(rawDevice, operationContext, enabled, slot);
        } else {
          await setKtmicroEqEnabled(rawDevice, operationContext, profile, enabled, slot);
        }
      });
    }
  };

  return Object.freeze(client);
}
