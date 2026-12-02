const REPORT_ID = 0x4B;
const READ = 0x80;
const WRITE = 0x01;
const END = 0x00;
const CMD_PEQ_VALUES = 0x09;

function toSigned16(lo, hi) {
  const value = lo | (hi << 8);
  return value > 0x7FFF ? value - 0x10000 : value;
}

export function decodeWalkplayFilter(data) {
  if (data.length < 34) throw new RangeError('WalkPlay filter response must contain at least 34 bytes.');
  const filterIndex = data[4];
  const rawFreq = data[27] | (data[28] << 8);
  const rawQ = data[29] | (data[30] << 8);
  const rawGain = toSigned16(data[31], data[32]);
  const freq = rawFreq === 0xFFFF ? 0 : rawFreq;
  const q = rawQ === 0xFFFF ? 0 : Math.round((rawQ / 256) * 100) / 100;
  const gain = Math.round((rawGain / 256) * 100) / 100;
  const type = ({ 1: 'LSQ', 2: 'PK', 3: 'HSQ' })[data[33]] ?? 'PK';
  const disabled = freq === 0 || q === 0;

  return { filterIndex, freq: disabled ? 0 : freq, q: disabled ? 0 : q, gain: disabled ? 0 : gain, type, disabled };
}

function quantizeQ30(value) {
  return Math.round(value * 1073741824) >>> 0;
}

function encodeBiquad(freq, gain, q) {
  const amplitude = Math.pow(10, gain / 40);
  const w0 = (freq * 2 * Math.PI) / 96000;
  const sin = Math.sin(w0);
  const cos = Math.cos(w0);
  const alpha = sin / (2 * q);
  const b0 = 1 + alpha * amplitude;
  const b1 = -2 * cos;
  const b2 = 1 - alpha * amplitude;
  const a0 = 1 + alpha / amplitude;
  const a1 = -2 * cos;
  const a2 = 1 - alpha / amplitude;
  const values = [
    b0 / a0, b1 / a0, b2 / a0,
    -(a1 / a0), -(a2 / a0)
  ];
  return values.flatMap(value => {
    const integer = quantizeQ30(value);
    return [integer & 0xFF, (integer >>> 8) & 0xFF, (integer >>> 16) & 0xFF, (integer >>> 24) & 0xFF];
  });
}

const filterTypeCode = { PK: 2, LSQ: 1, HSQ: 3 };

export function buildWalkplayFilterPacket(index, filter, slot) {
  const disabled = filter.disabled === true;
  const freq = disabled ? 0 : Math.round(filter.freq);
  const gain = disabled ? 0 : filter.gain;
  const q = disabled ? 0 : filter.q;
  const coefficients = disabled ? new Array(20).fill(0) : encodeBiquad(freq, gain, q);
  const type = filterTypeCode[filter.type] ?? 2;
  const values = [
    WRITE, CMD_PEQ_VALUES, 0x18, 0x00, index, 0x00, 0x00,
    ...coefficients,
    freq & 0xFF, (freq >>> 8) & 0xFF,
    Math.round(q * 256) & 0xFF, (Math.round(q * 256) >>> 8) & 0xFF,
    Math.round(gain * 256) & 0xFF, (Math.round(gain * 256) >>> 8) & 0xFF,
    type, 0x00, slot, END
  ];
  return { reportId: REPORT_ID, packet: new Uint8Array(values) };
}

export const WALKPLAY_COMMANDS = Object.freeze({
  read: READ,
  write: WRITE,
  end: END,
  peqValues: CMD_PEQ_VALUES,
  flashEq: 0x01,
  globalGain: 0x03,
  version: 0x0C,
  tempWrite: 0x0A
});
