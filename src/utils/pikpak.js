/* global AbortController */
// PikPak client for ReelOFF.
//
// PikPak has no public API. This is a port of the protocol used by the
// community "pikpakapi" Python client (login with captcha handshake, token
// refresh, file listing, file details). It can break whenever PikPak changes
// its backend, so every failure is turned into a readable message.
//
// This file is deliberately free of React Native imports: hashing is injected
// (see pikpakCrypto.js) so the protocol can be unit-tested in plain Node.

const CLIENT_ID = 'YNxT9w7GMdWvEOKa';
const CLIENT_SECRET = 'dbw2OtmVEeuUvIptb1Coyg';
const CLIENT_VERSION = '1.47.1';
const PACKAGE_NAME = 'com.pikcloud.pikpak';
const SDK_VERSION = '2.0.4.204000 '; // trailing space is part of the reference client
const USER_HOST = 'https://user.mypikpak.com';
const API_HOST = 'https://api-drive.mypikpak.com';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const SALTS = [
  'Gez0T9ijiI9WCeTsKSg3SMlx',
  'zQdbalsolyb1R/',
  'ftOjr52zt51JD68C3s',
  'yeOBMH0JkbQdEFNNwQ0RI9T3wU/v',
  'BRJrQZiTQ65WtMvwO',
  'je8fqxKPdQVJiy1DM6Bc9Nb1',
  'niV',
  '9hFCW2R1',
  'sHKHpe2i96',
  'p7c5E6AcXQ/IJUuAEC9W6',
  '',
  'aRv9hjc9P+Pbn+u3krN6',
  'BzStcgE8qVdqjEH16l4',
  'SqgeZvL5j9zoHP95xWHt',
  'zVof5yaJkPe3VFpadPof',
];

const VIDEO_EXT = /\.(mp4|mkv|webm|mov|m4v|avi|ts|3gp|flv|wmv)$/i;

export class PikPakError extends Error {
  /** kind: 'auth' | 'captcha' | 'network' | 'api' */
  constructor(message, kind = 'api') {
    super(message);
    this.name = 'PikPakError';
    this.kind = kind;
  }
}

// ---------------------------------------------------------------- signing

export async function captchaSign(md5, deviceId, timestamp) {
  let sign = CLIENT_ID + CLIENT_VERSION + PACKAGE_NAME + deviceId + timestamp;
  for (const salt of SALTS) sign = await md5(sign + salt);
  return `1.${sign}`;
}

export async function deviceSign({ sha1, md5 }, deviceId) {
  const sha = await sha1(`${deviceId}${PACKAGE_NAME}1appkey`);
  return `div101.${deviceId}${await md5(sha)}`;
}

async function buildUserAgent(crypto, deviceId, userId) {
  const sign = await deviceSign(crypto, deviceId);
  return [
    `ANDROID-${PACKAGE_NAME}/${CLIENT_VERSION}`,
    'protocolVersion/200',
    'accesstype/',
    `clientid/${CLIENT_ID}`,
    `clientversion/${CLIENT_VERSION}`,
    'action_type/',
    'networktype/WIFI',
    'sessionid/',
    `deviceid/${deviceId}`,
    'providername/NONE',
    `devicesign/${sign}`,
    'refresh_token/',
    `sdkversion/${SDK_VERSION}`,
    `datetime/${Date.now()}`,
    `usrno/${userId || ''}`,
    `appname/${PACKAGE_NAME}`,
    'session_origin/',
    'grant_type/',
    'appid/',
    'clientip/',
    'devicename/Xiaomi_M2004j7ac',
    'osversion/13',
    'platformversion/10',
    'accessmode/',
    'devicemodel/M2004J7AC',
  ].join(' ');
}

export function randomDeviceId() {
  let id = '';
  for (let i = 0; i < 32; i++) id += Math.floor(Math.random() * 16).toString(16);
  return id;
}

function toQuery(params) {
  return Object.entries(params || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
}

// ----------------------------------------------------------------- client

export class PikPakClient {
  /**
   * @param crypto  { md5(str)->hex, sha1(str)->hex } (async)
   * @param deviceId stable 32-hex id for this install
   * @param session  { accessToken, refreshToken, userId } | null
   * @param onSession called whenever tokens change, so the app can persist them
   * @param credentials { username, password } used to re-login if refresh fails
   * @param fetchImpl injectable fetch (tests)
   */
  constructor({ crypto, deviceId, session = null, onSession, credentials = null, fetchImpl }) {
    this.crypto = crypto;
    this.deviceId = deviceId;
    this.session = session;
    this.onSession = onSession;
    this.credentials = credentials;
    this.fetch = fetchImpl || ((...args) => fetch(...args));
  }

  get isLoggedIn() {
    return Boolean(this.session?.accessToken);
  }

  async _headers({ auth = true, captchaToken } = {}) {
    const headers = {
      'User-Agent': captchaToken
        ? await buildUserAgent(this.crypto, this.deviceId, this.session?.userId)
        : BROWSER_UA,
      'Content-Type': 'application/json; charset=utf-8',
      'X-Device-Id': this.deviceId,
    };
    if (auth && this.session?.accessToken) {
      headers.Authorization = `Bearer ${this.session.accessToken}`;
    }
    if (captchaToken) headers['X-Captcha-Token'] = captchaToken;
    return headers;
  }

  async _send(method, url, { params, body, headers }) {
    const query = toQuery(params);
    const target = query ? `${url}${url.includes('?') ? '&' : '?'}${query}` : url;
    let lastError;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 20000) : null;
        let res;
        try {
          res = await this.fetch(target, {
            method,
            headers,
            body: body === undefined ? undefined : body,
            signal: controller?.signal,
          });
        } finally {
          if (timer) clearTimeout(timer);
        }
        const text = await res.text();
        let json = {};
        if (text) {
          try {
            json = JSON.parse(text);
          } catch (_) {
            if (res.ok) return {};
            throw new PikPakError(`Respons PikPak tidak valid (HTTP ${res.status}).`, 'api');
          }
        }
        return json || {};
      } catch (e) {
        if (e instanceof PikPakError) throw e;
        lastError = e;
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
    throw new PikPakError(
      `Tidak bisa terhubung ke PikPak (${lastError?.message || 'jaringan'}). Cek koneksi internet.`,
      'network'
    );
  }

  _raise(json) {
    const code = json.error_code;
    const desc = json.error_description || json.error;
    if (json.error === 'invalid_account_or_password' || json.error === 'invalid_grant') {
      throw new PikPakError('Email/nomor atau password PikPak salah.', 'auth');
    }
    if (json.error === 'captcha_invalid' || code === 9 || /captcha/i.test(desc || '')) {
      throw new PikPakError(
        `PikPak meminta verifikasi captcha (${desc}). Login dulu di aplikasi/situs resmi PikPak, lalu coba lagi.`,
        'captcha'
      );
    }
    throw new PikPakError(
      `PikPak: ${desc || 'error tidak dikenal'}${code ? ` (kode ${code})` : ''}`,
      'api'
    );
  }

  /** Authenticated request with one automatic token refresh / re-login on expiry. */
  async _call(method, url, { params, body, captchaToken, retried = false } = {}) {
    const headers = await this._headers({ captchaToken });
    const json = await this._send(method, url, {
      params,
      body: body ? JSON.stringify(body) : undefined,
      headers,
    });
    if (!json.error) return json;
    if (json.error_code === 16 && !retried) {
      await this._renewSession();
      return this._call(method, url, { params, body, captchaToken, retried: true });
    }
    return this._raise(json);
  }

  async _renewSession() {
    if (this.session?.refreshToken) {
      const headers = await this._headers({ auth: false });
      const json = await this._send('POST', `${USER_HOST}/v1/auth/token`, {
        headers,
        body: JSON.stringify({
          client_id: CLIENT_ID,
          refresh_token: this.session.refreshToken,
          grant_type: 'refresh_token',
        }),
      });
      if (!json.error && json.access_token) {
        this._setSession(json);
        return;
      }
    }
    if (this.credentials?.username && this.credentials?.password) {
      await this.login(this.credentials.username, this.credentials.password);
      return;
    }
    throw new PikPakError('Sesi PikPak habis. Masuk lagi di pengaturan.', 'auth');
  }

  _setSession(info) {
    this.session = {
      accessToken: info.access_token,
      refreshToken: info.refresh_token,
      userId: info.sub,
    };
    this.onSession?.(this.session);
  }

  async _captchaInit(action, meta) {
    let metaData = meta;
    if (!metaData) {
      const t = String(Date.now());
      metaData = {
        captcha_sign: await captchaSign(this.crypto.md5, this.deviceId, t),
        client_version: CLIENT_VERSION,
        package_name: PACKAGE_NAME,
        user_id: this.session?.userId,
        timestamp: t,
      };
    }
    const headers = await this._headers({ auth: false });
    const json = await this._send('POST', `${USER_HOST}/v1/shield/captcha/init`, {
      headers,
      body: JSON.stringify({
        client_id: CLIENT_ID,
        action,
        device_id: this.deviceId,
        meta: metaData,
      }),
    });
    if (json.error) this._raise(json);
    if (!json.captcha_token)
      throw new PikPakError('PikPak tidak memberi captcha token.', 'captcha');
    return json.captcha_token;
  }

  async login(username, password) {
    const user = (username || '').trim();
    if (!user || !password) throw new PikPakError('Isi email/nomor dan password PikPak.', 'auth');

    const url = `${USER_HOST}/v1/auth/signin`;
    const meta = {};
    if (/^\w+([-+.]\w+)*@\w+([-.]\w+)*\.\w+([-.]\w+)*$/.test(user)) meta.email = user;
    else if (/^\d{11,18}$/.test(user)) meta.phone_number = user;
    else meta.username = user;

    const captchaToken = await this._captchaInit(`POST:${url}`, meta);
    // The reference client sends a JSON body with this content type; the server accepts it.
    const headers = await this._headers({ auth: false });
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    const json = await this._send('POST', url, {
      headers,
      body: JSON.stringify({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        password,
        username: user,
        captcha_token: captchaToken,
      }),
    });
    if (json.error) this._raise(json);
    if (!json.access_token)
      throw new PikPakError('Login PikPak gagal: token tidak diterima.', 'auth');
    this.credentials = { username: user, password };
    this._setSession(json);
    return this.session;
  }

  /**
   * Lists a folder. Pass folders=true to list sub-folders only (folder picker).
   * Returns { files, nextPageToken }.
   */
  async listFiles({ parentId, pageToken, limit = 100, folders = false } = {}) {
    const filters = { trashed: { eq: false }, phase: { eq: 'PHASE_TYPE_COMPLETE' } };
    if (folders) filters.kind = { eq: 'drive#folder' };
    const json = await this._call('GET', `${API_HOST}/drive/v1/files`, {
      params: {
        parent_id: parentId,
        thumbnail_size: 'SIZE_MEDIUM',
        limit,
        with_audit: 'true',
        page_token: pageToken,
        filters: JSON.stringify(filters),
      },
    });
    return { files: json.files || [], nextPageToken: json.next_page_token || null };
  }

  /** Full file record (fresh signed links). Needs a per-file captcha token. */
  async fileDetails(fileId) {
    const captchaToken = await this._captchaInit(`GET:/drive/v1/files/${fileId}`);
    return this._call('GET', `${API_HOST}/drive/v1/files/${fileId}`, { captchaToken });
  }
}

// ------------------------------------------------------------ feed helpers

export function isVideoFile(file) {
  if (!file || file.kind === 'drive#folder') return false;
  const mime = (file.mime_type || '').toLowerCase();
  return (
    mime.startsWith('video/') || file.file_category === 'VIDEO' || VIDEO_EXT.test(file.name || '')
  );
}

export function streamUrlOf(file) {
  return file?.web_content_link || file?.medias?.[0]?.link?.url || null;
}

export function toFeedItem(file, url, folderName) {
  const size = file.params || {};
  return {
    id: `pk-${file.id}`,
    source: 'pikpak',
    kind: 'video',
    uri: url,
    posterUri: file.thumbnail_link || null,
    filename: file.name,
    pikpakId: file.id,
    author: 'PikPak',
    channelName: folderName || 'PikPak',
    caption: file.name || '',
    timestamp: file.created_time || null,
    width: Number(size.width) > 0 ? Number(size.width) : undefined,
    height: Number(size.height) > 0 ? Number(size.height) : undefined,
  };
}

/**
 * Walks a folder (and optionally its sub-folders) page by page and hands out
 * videos in batches. Keeps its position between calls so the feed can load "more".
 *
 * shuffle = false: videos come in listing order.
 * shuffle = true:  PikPak can only be listed page by page, so a truly random pick
 *   needs the whole library. Instead the scanner crawls random sub-folders (a random
 *   frontier node each step) and always grows its pool by at least one page per
 *   batch, then serves random videos from everything found so far. Every session
 *   starts from a different place, and each video is shown at most once per pass.
 */
export class FolderScanner {
  constructor(
    client,
    { folderId = '', folderName = 'PikPak', recursive = true, shuffle = false, rand } = {}
  ) {
    this.client = client;
    this.recursive = recursive;
    this.shuffle = shuffle;
    this.rand = rand || Math.random;
    this.frontier = [{ id: folderId, name: folderName, token: null }];
    this.folderSeen = new Set([folderId]);
    this.poolIds = new Set();
    this.fresh = []; // videos found but not served yet: { file, folderName }
    this.served = 0;
  }

  get hasMore() {
    return this.frontier.length > 0 || this.fresh.length > 0;
  }

  /** Lists one page of one folder and adds what it finds. */
  async _crawlStep() {
    const index = this.shuffle ? Math.floor(this.rand() * this.frontier.length) : 0;
    const node = this.frontier[index];
    const { files, nextPageToken } = await this.client.listFiles({
      parentId: node.id,
      pageToken: node.token,
    });
    for (const file of files) {
      if (isVideoFile(file)) {
        if (this.poolIds.has(file.id)) continue;
        this.poolIds.add(file.id);
        this.fresh.push({ file, folderName: node.name });
      } else if (this.recursive && file.kind === 'drive#folder' && !this.folderSeen.has(file.id)) {
        this.folderSeen.add(file.id);
        this.frontier.push({ id: file.id, name: file.name, token: null });
      }
    }
    if (nextPageToken) node.token = nextPageToken;
    else this.frontier.splice(index, 1);
  }

  _take() {
    if (!this.shuffle) return this.fresh.shift();
    const i = Math.floor(this.rand() * this.fresh.length);
    const last = this.fresh.pop();
    if (i === this.fresh.length) return last;
    const picked = this.fresh[i];
    this.fresh[i] = last;
    return picked;
  }

  async nextBatch({ minItems = 12, maxRequests = 6 } = {}) {
    // The very first shuffled batch draws from a wider pool so it is not just one page.
    const want = this.shuffle && this.served === 0 ? minItems * 4 : minItems;
    const minSteps = this.shuffle ? 1 : 0;
    let requests = 0;
    while (
      this.frontier.length &&
      requests < maxRequests &&
      (this.fresh.length < want || requests < minSteps)
    ) {
      requests++;
      await this._crawlStep();
    }

    const found = [];
    while (found.length < minItems && this.fresh.length) found.push(this._take());
    this.served += found.length;

    // The list response normally carries a playable link; fetch details only when it doesn't.
    const results = new Array(found.length).fill(null);
    let cursor = 0;
    const worker = async () => {
      while (cursor < found.length) {
        const at = cursor++;
        const { file, folderName } = found[at];
        let url = streamUrlOf(file);
        let record = file;
        if (!url) {
          try {
            record = await this.client.fileDetails(file.id);
            url = streamUrlOf(record);
          } catch (_) {
            url = null;
          }
        }
        if (url) results[at] = toFeedItem({ ...file, ...record }, url, folderName);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    return results.filter(Boolean);
  }
}
