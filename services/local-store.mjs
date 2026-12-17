/** Same compare-and-set contract as the deploy-scoped store. Loopback use only. */
export class MemoryStore {
  #items = new Map();
  #counter = 0;
  list({prefix = '', paginate = false} = {}) {
    if (paginate) return this.#pages(prefix);
    return Promise.resolve({blobs: [...this.#items.keys()].filter(k => k.startsWith(prefix)).map(key => ({key}))});
  }
  async *#pages(prefix) {
    let blobs = [];
    for (const [key,{etag}] of this.#items) {
      if (!key.startsWith(prefix)) continue;
      blobs.push({key,etag});
      if (blobs.length === 256) {
        yield {blobs,directories:[]};
        blobs = [];
      }
    }
    if (blobs.length) yield {blobs,directories:[]};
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
