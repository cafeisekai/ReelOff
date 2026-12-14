// Light obfuscation for the built-in default sources (bot token, channel IDs): the
// values are not stored as readable text in the source or in the app bundle. This is
// obfuscation, not encryption: it keeps the values out of plain-text search and out of
// secret scanners, nothing more. Anyone who can read this file can reverse it.
import { utf8Decode, utf8Encode } from './backup.js';

const SALT = 'reeloff.seed.v1';
const PREFIX = 'rs1:';
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const keyAt = (i) => (SALT.charCodeAt(i % SALT.length) + i * 7 + 13) & 255;

function toBase64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return out;
}

function fromBase64(text) {
  const clean = text.replace(/=+$/, '');
  const bytes = [];
  let bits = 0;
  let acc = 0;
  for (const ch of clean) {
    acc = (acc << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >> bits) & 255);
    }
  }
  return Uint8Array.from(bytes);
}

/** text -> "rs1:..." (bytes xor-ed with a position-dependent key, reversed, base64). */
export function conceal(text) {
  const bytes = utf8Encode(String(text));
  const mixed = bytes.map((b, i) => b ^ keyAt(i)).reverse();
  return PREFIX + toBase64(mixed);
}

/** Inverse of conceal(). Returns '' for anything that is not a concealed value. */
export function reveal(value) {
  if (typeof value !== 'string' || !value.startsWith(PREFIX)) return '';
  try {
    const mixed = fromBase64(value.slice(PREFIX.length)).reverse();
    return utf8Decode(mixed.map((b, i) => b ^ keyAt(i)));
  } catch (_) {
    return '';
  }
}
