/* eslint-env node */
// Hanya dipakai di salinan kerja uji tampilan (lihat jalankan.sh), bukan di aplikasi.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
const t = (f) => path.join(__dirname, 'tools/ui-test/tiruan', f);
const MOCK = {
  'expo-file-system': t('file-system.js'),
  'expo-file-system/legacy': t('legacy.js'),
  'expo-media-library': t('kosong.js'),
  'expo-notifications': t('kosong.js'),
  'expo-secure-store': t('secure-store.js'),
  'expo-network': t('network.js'),
};
config.resolver.resolveRequest = (ctx, name, platform) => {
  if (platform === 'web') {
    if (MOCK[name]) return { type: 'sourceFile', filePath: MOCK[name] };
    if (/(^|\/)data\/files$|^\.\/files$/.test(name))
      return { type: 'sourceFile', filePath: t('files.js') };
  }
  return ctx.resolveRequest(ctx, name, platform);
};
module.exports = config;
