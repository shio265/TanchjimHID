export class TanchjimHidError extends Error {
  constructor(code, message, options = {}) {
    super(message, options);
    this.name = 'TanchjimHidError';
    this.code = code;
  }
}

export function fail(code, message, options) {
  throw new TanchjimHidError(code, message, options);
}
