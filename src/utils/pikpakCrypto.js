import * as Crypto from 'expo-crypto';

// Hex digests, as required by PikPak's request signing.
export const pikpakCrypto = {
  md5: (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.MD5, text),
  sha1: (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA1, text),
};
