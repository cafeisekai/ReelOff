import { reveal } from '../utils/seedCodec';
import { SEED_TOKEN } from './seed.generated';

// Built-in default Discord sources (concealed, see utils/seedCodec.js): 5 video and
// 2 image channels. They only fill an empty install; after that they are ordinary
// entries the user can change, add to or delete.
const SEED_CHANNEL_IDS =
  'rs1:74qrqq9puXNXWVBfKXZxeQYAEgXZBPskNMg2hdLt0Of4+P5LiF6kpqiiel5ZVVRub28kZjUNFhUW0yA6OzXO2sSPx77984v1TJOWk6y4s7RzsABVa2BtMm0YCAoWKhDrIfLAx9rFkOri5P6OhZheklCourW4DVdQX1RlfmY7dM8QFCsD+STGMsfR1N6T7LiKjYSKXq6hr7uxWyQ=';

/** { token, channelIds } of the built-in sources; token is '' when the build had none. */
export function getSeed() {
  let channelIds = [];
  try {
    const parsed = JSON.parse(reveal(SEED_CHANNEL_IDS));
    if (Array.isArray(parsed)) channelIds = parsed.filter((id) => /^\d{15,25}$/.test(id));
  } catch (_) {
    channelIds = [];
  }
  return { token: reveal(SEED_TOKEN), channelIds };
}
