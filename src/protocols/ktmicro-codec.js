const COMMAND_READ = 0x52;
const COMMAND_WRITE = 0x57;
const COMMAND_COMMIT = 0x53;
const REPORT_ID = 0x4B;

export function decodeKtmicroGainFrequency(data, compensate2X = false) {
  if (data.length < 10) throw new RangeError('KTMicro gain/frequency response must contain 10 bytes.');
  const rawGain = data[6] | (data[7] << 8);
  const gain = (rawGain > 0x7FFF ? rawGain - 0x10000 : rawGain) / 10;
  const rawFreq = data[8] | (data[9] << 8);
  return { gain, freq: compensate2X ? rawFreq * 2 : rawFreq };
}

export function decodeKtmicroQ(data) {
  if (data.length < 9) throw new RangeError('KTMicro Q response must contain 9 bytes.');
  const q = (data[6] | (data[7] << 8)) / 1000;
  const type = ({ 0: 'PK', 3: 'LSQ', 4: 'HSQ' })[data[8]] ?? 'PK';
  return { q, type };
}

export function buildKtmicroReadPacket(register) {
  return new Uint8Array([register, 0, 0, 0, COMMAND_READ, 0, 0, 0, 0, 0]);
}

export function buildKtmicroWritePacket(register, freq, gain) {
  let rawGain = Math.round(gain * 10);
  if (rawGain < 0) rawGain += 0x10000;
  const rawFreq = Math.round(freq);
  return new Uint8Array([
    register, 0, 0, 0, COMMAND_WRITE, 0,
    rawGain & 0xFF, (rawGain >>> 8) & 0xFF,
    rawFreq & 0xFF, (rawFreq >>> 8) & 0xFF
  ]);
}

export function buildKtmicroQPacket(register, q, type) {
  const rawQ = Math.round(q * 1000);
  const filterType = ({ PK: 0, LSQ: 3, HSQ: 4 })[type] ?? 0;
  return new Uint8Array([
    register, 0, 0, 0, COMMAND_WRITE, 0,
    rawQ & 0xFF, (rawQ >>> 8) & 0xFF, filterType, 0
  ]);
}

export function buildKtmicroSlotPacket(slotId) {
  return new Uint8Array([0x24, 0, 0, 0, COMMAND_WRITE, 0, slotId, 0, 0, 0]);
}

export function buildKtmicroCommitPacket() {
  return new Uint8Array([0, 0, 0, 0, COMMAND_COMMIT, 0, 0, 0, 0, 0]);
}

export function ktmicroRegisterForBand(index) {
  const freqRegister = 0x26 + index * 2;
  return { freq: freqRegister, q: freqRegister + 1 };
}

export const KTMICRO_COMMANDS = Object.freeze({
  read: COMMAND_READ,
  write: COMMAND_WRITE,
  commit: COMMAND_COMMIT,
  reportId: REPORT_ID,
  globalGain: 0x66
});
