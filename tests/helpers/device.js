export function fakeDevice(productName, { vendorId = 0x0104, productId = 1 } = {}) {
  const inputReportListeners = new Set();
  const device = {
    vendorId,
    productId,
    productName,
    opened: false,
    opens: 0,
    closes: 0,
    reports: [],
    inputReportListeners,
    onSend: null,

    async open() {
      this.opened = true;
      this.opens++;
    },

    async close() {
      this.opened = false;
      this.closes++;
    },

    addEventListener(type, listener) {
      if (type === 'inputreport') inputReportListeners.add(listener);
    },

    removeEventListener(type, listener) {
      if (type === 'inputreport') inputReportListeners.delete(listener);
    },

    async sendReport(reportId, data) {
      const packet = new Uint8Array(data).slice();
      this.reports.push({ reportId, data: packet });
      return this.onSend?.(reportId, packet);
    },

    emitInputReport(data, reportId = 0x99) {
      const view = data instanceof DataView
        ? data
        : new DataView(new Uint8Array(data).buffer);
      const event = new Event('inputreport');
      Object.defineProperties(event, {
        data: { value: view },
        reportId: { value: reportId }
      });
      for (const listener of [...inputReportListeners]) listener(event);
    }
  };
  return device;
}

export function fakeHid(device, selected = [device]) {
  const disconnectListeners = new Set();
  let devices = [device];
  return {
    raw: device,
    requests: 0,
    lastRequest: null,

    async requestDevice(options) {
      this.requests++;
      this.lastRequest = options;
      return selected;
    },

    async getDevices() {
      return devices;
    },

    addEventListener(type, listener) {
      if (type === 'disconnect') disconnectListeners.add(listener);
    },

    removeEventListener(type, listener) {
      if (type === 'disconnect') disconnectListeners.delete(listener);
    },

    unplug(target = device) {
      devices = devices.filter(candidate => candidate !== target);
      for (const listener of [...disconnectListeners]) listener({ device: target });
    }
  };
}
