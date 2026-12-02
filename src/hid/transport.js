import { TanchjimHidError } from '../errors.js';

export function isSupported(hid = globalThis.navigator?.hid) {
  return !!hid &&
    typeof hid.requestDevice === 'function' &&
    typeof hid.getDevices === 'function';
}

export function sendReport(device, reportId, packet) {
  if (!device?.opened) {
    throw new TanchjimHidError('NOT_CONNECTED', 'The USB HID device is not open.');
  }
  return device.sendReport(reportId, new Uint8Array(packet));
}

export function requestReport(device, reportId, packet, matches, protocol, timeoutMs = 1000) {
  if (!device?.opened) {
    return Promise.reject(new TanchjimHidError('NOT_CONNECTED', 'The USB HID device is not open.'));
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      device.removeEventListener('inputreport', onReport);
    };
    const finish = (action, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      action(value);
    };
    const onReport = event => {
      try {
        const view = event.data;
        const data = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();
        if (matches(data)) finish(resolve, data);
      } catch (cause) {
        finish(reject, new TanchjimHidError('PROTOCOL_ERROR', `${protocol} response could not be decoded.`, { cause }));
      }
    };
    const timer = setTimeout(() => {
      finish(reject, new TanchjimHidError('TIMEOUT', `Timed out waiting for a ${protocol} HID response.`));
    }, timeoutMs);

    try {
      device.addEventListener('inputreport', onReport);
      Promise.resolve(sendReport(device, reportId, packet)).catch(cause => {
        finish(reject, new TanchjimHidError('IO_ERROR', `Could not send a ${protocol} HID report.`, { cause }));
      });
    } catch (cause) {
      finish(reject, new TanchjimHidError('IO_ERROR', `Could not send a ${protocol} HID report.`, { cause }));
    }
  });
}
