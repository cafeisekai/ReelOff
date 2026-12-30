export const NetworkStateType = { CELLULAR: 'CELLULAR', WIFI: 'WIFI', NONE: 'NONE' };
const now = () => ({
  type: window.__jaringan || 'WIFI',
  isConnected: window.__jaringan !== 'NONE',
});
export const getNetworkStateAsync = async () => now();
// Uji memanggil window.__gantiJaringan('NONE') dan sejenisnya.
const listeners = new Set();
window.__gantiJaringan = (type) => {
  window.__jaringan = type;
  listeners.forEach((l) => l(now()));
};
export const addNetworkStateListener = (l) => {
  listeners.add(l);
  return { remove: () => listeners.delete(l) };
};
