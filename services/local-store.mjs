/** Same compare-and-set contract as the deploy-scoped store. Loopback use only. */
export class MemoryStore {
  #items = new Map();
  #counter = 0;
  async list({prefix = ''} = {}) {
    return {blobs: [...this.#items.keys()].filter(k => k.startsWith(prefix)).map(key => ({key}))};
  }
  async getWithMetadata(key) { return structuredClone(this.#items.get(key) || null); }
  async setJSON(key, data, {onlyIfMatch, onlyIfNew} = {}) {
    const prev = this.#items.get(key);
    if ((onlyIfNew && prev) || (onlyIfMatch && prev?.etag !== onlyIfMatch)) return {modified: false};
    this.#items.set(key, {data: structuredClone(data), etag: String(++this.#counter)});
    return {modified: true};
  }
  async delete(key) { this.#items.delete(key); }
}
