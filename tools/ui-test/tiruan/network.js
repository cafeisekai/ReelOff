export const NetworkStateType = { CELLULAR: 'CELLULAR', WIFI: 'WIFI' };
export const getNetworkStateAsync = async () => ({ type: window.__jaringan || 'WIFI' });
export const addNetworkStateListener = () => ({ remove() {} });
