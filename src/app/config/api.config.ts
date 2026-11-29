const isBrowser = typeof window !== 'undefined';
const hostname = isBrowser ? window.location.hostname : '';
const isLocalHost =
  hostname === 'localhost' ||
  hostname === '127.0.0.1';

export const API_BASE_URL = isLocalHost && window.location.port === '4200'
  ? `${window.location.protocol}//${hostname}:5045`
  : '';
