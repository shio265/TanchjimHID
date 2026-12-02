import { TanchjimHidError } from '../errors.js';
import { requestReport, sendReport } from '../hid/transport.js';
import { buildWalkplayFilterPacket, decodeWalkplayFilter, WALKPLAY_COMMANDS } from './walkplay-codec.js';

const REPORT_ID = 0x4B;
const { read: READ, write: WRITE, end: END, peqValues, flashEq, globalGain, version, tempWrite } = WALKPLAY_COMMANDS;

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function request(device, context, command, packet, matches, timeoutMs = context.timeoutMs) {
  return requestReport(
    device, REPORT_ID, packet,
    data => data[1] === command && matches(data),
    'WalkPlay', timeoutMs
  );
}

export async function getWalkplayCurrentSlot(device, context) {
  const versionResponse = await request(
    device, context, version, [READ, version, END],
    data => data.length >= 6
  );
  const versionText = String.fromCharCode(...versionResponse.slice(3, 6));
  device.version = Number.parseFloat(versionText);

  const slotResponse = await request(
    device, context, peqValues, [READ, peqValues, END],
    data => data.length > 35
  );
  const slot = slotResponse[35];
  if (!Number.isInteger(slot)) {
    throw new TanchjimHidError('PROTOCOL_ERROR', 'WalkPlay did not return a current EQ slot.');
  }
  return slot;
}

export async function readWalkplayConfig(device, profile, context) {
  const filters = [];
  for (let index = 0; index < profile.maxFilters; index++) {
    const response = await request(
      device,
      context,
      peqValues,
      [READ, peqValues, 0, 0, index, END],
      data => data.length >= 34 && data[4] === index
    );
    filters.push(decodeWalkplayFilter(response));
  }

  const gainResponse = await request(
    device, context, globalGain, [READ, globalGain, 0],
    data => data.length >= 5
  );
  const rawGain = gainResponse[4];
  const decodedGain = rawGain > 127 ? rawGain - 256 : rawGain;
  return { filters, globalGain: decodedGain };
}

export async function writeWalkplayConfig(device, profile, context, slot, globalGainValue, filters) {
  for (let index = 0; index < profile.maxFilters; index++) {
    const { reportId, packet } = buildWalkplayFilterPacket(index, filters[index], slot);
    await sendReport(device, reportId, packet);
    await delay(20);
  }

  await sendReport(device, REPORT_ID, [WRITE, globalGain, 0x02, 0, Math.round(globalGainValue)]);
  await delay(50);
  await sendReport(device, REPORT_ID, [WRITE, tempWrite, 0x04, 0, 0, 0xFF, 0xFF, END]);
  await delay(50);
  await sendReport(device, REPORT_ID, [WRITE, flashEq, 0x01, END]);
}

export async function setWalkplayEqEnabled(device, context, enabled, slot) {
  const selectedSlot = enabled ? slot : 0;
  await sendReport(device, REPORT_ID, [WRITE, flashEq, enabled ? 1 : 0, selectedSlot, END]);
}
