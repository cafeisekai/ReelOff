// expo-file-system tiruan: berkas disimpan di memori.
const store = (window.__berkas = window.__berkas || {});
const join = (parts) => parts.map((p) => p?.uri || p).join('/');
export class File {
  constructor(...parts) {
    this.uri = join(parts);
  }
  get name() {
    return this.uri.split('/').pop();
  }
  get exists() {
    return this.uri in store;
  }
  get size() {
    return store[this.uri]?.length || 0;
  }
  create() {
    store[this.uri] = '';
  }
  write(x) {
    store[this.uri] = x;
  }
  async text() {
    return store[this.uri];
  }
  textSync() {
    return store[this.uri];
  }
  delete() {
    delete store[this.uri];
  }
}
export class Directory {
  constructor(...parts) {
    this.uri = join(parts);
    this.exists = true;
  }
  create() {}
  delete() {}
  list() {
    return [];
  }
}
export const Paths = { cache: 'file:///cache', document: 'file:///document' };
