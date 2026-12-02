import { TanchjimHidError } from '../errors.js';
import { requestReport, sendReport } from '../hid/transport.js';
import {
  buildKtmicroCommitPacket,
  buildKtmicroQPacket,
  buildKtmicroReadPacket,
  buildKtmicroSlotPacket,
  buildKtmicroWritePacket,
  decodeKtmicroGainFrequency,
  decodeKtmicroQ,
  ktmicroRegisterForBand,
  KTMICRO_COMMANDS
} from './ktmicro-codec.js';

const REPORT_ID = KTMICRO_COMMANDS.reportId;
const { read: READ, write: WRITE, globalGain: GLOBAL_GAIN } = KTMICRO_COMMANDS;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function request(device, context, register, command, packet) {
  return requestReport(
    device,
    REPORT_ID,
    packet,
    data => data.length >= 6 && data[0] === register && data[4] === command,
    'KTMicro',
    context.timeoutMs
  );
}

export async function getKtmicroCurrentSlot(device, context) {
  const packet = new Uint8Array([0x24, 0, 0, 0, READ, 0, 0x03, 0, 0, 0]);
  const response = await requestReport(
    device, REPORT_ID, packet, data => data.length >= 7 && data[0] === 0x24 && data[4] === READ,
    'KTMicro', context.timeoutMs
  );
  return response[6];
}

export async function readKtmicroConfig(device, profile, context) {
  const filters = [];
  for (let index = 0; index < profile.maxFilters; index++) {
    const registers = ktmicroRegisterForBand(index);
    const gainFrequencyResponse = await request(
      device, context, registers.freq, READ, buildKtmicroReadPacket(registers.freq)
    );
    const qResponse = await request(
      device, context, registers.q, READ, buildKtmicroReadPacket(registers.q)
    );
    filters.push({
      ...decodeKtmicroGainFrequency(gainFrequencyResponse),
      ...decodeKtmicroQ(qResponse),
      disabled: false
    });
  }

  let globalGain = 0;
  if (profile.supportsManualGlobalGain) {
    const response = await requestReport(
      device,
      REPORT_ID,
      buildKtmicroReadPacket(GLOBAL_GAIN),
      data => data.length >= 7 && data[0] === GLOBAL_GAIN && data[4] === READ,
      'KTMicro',
      context.timeoutMs
    );
    globalGain = response[6] > 127 ? response[6] - 256 : response[6];
  }
  return { filters, globalGain };
}

export async function writeKtmicroConfig(device, profile, context, slot, globalGainValue, filters) {
  const currentSlot = await getKtmicroCurrentSlot(device, context);
  if (currentSlot === profile.disabledPresetId || currentSlot !== slot) {
    const enablePacket = buildKtmicroSlotPacket(slot);
    await request(device, context, 0x24, WRITE, enablePacket);
    await delay(200);
  }

  for (let index = 0; index < profile.maxFilters; index++) {
    const filter = filters[index];
    const registers = ktmicroRegisterForBand(index);
    const gain = filter.disabled ? 0 : filter.gain;
    await sendReport(device, REPORT_ID, buildKtmicroWritePacket(registers.freq, filter.freq, gain));
    await sendReport(device, REPORT_ID, buildKtmicroQPacket(
      registers.q, filter.disabled ? 1 : filter.q, filter.type
    ));
  }

  if (profile.supportsManualGlobalGain) {
    const gain = Math.round(globalGainValue);
    const raw = gain < 0 ? gain + 256 : gain;
    await sendReport(device, REPORT_ID, [GLOBAL_GAIN, 0, 0, 0, WRITE, 0, raw, 0, 0, 0]);
  }

  await request(device, context, 0, KTMICRO_COMMANDS.commit, buildKtmicroCommitPacket());
  await delay(1000);
  return slot;
}

export async function setKtmicroEqEnabled(device, context, profile, enabled, slot) {
  const targetSlot = enabled ? slot : profile.disabledPresetId;
  if (!Number.isInteger(targetSlot) || targetSlot < 0 || targetSlot > 0xFF) {
    throw new TanchjimHidError('INVALID_CONFIG', 'KTMicro EQ slot must be an unsigned byte.');
  }
  await request(device, context, 0x24, WRITE, buildKtmicroSlotPacket(targetSlot));
}
