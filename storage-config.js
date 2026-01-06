// storage-config.js - Multi-mode storage discovery
class StorageConfig {
  constructor() {
    this._cache = new Map();
    this.CACHE_TTL = 5 * 24 * 60 * 60 * 1000; // 5 days
  }

  async getStorageRoot(session) {
    // Check cache
    const cached = this._getCached('storageRoot');
    if (cached) return cached;

    let root;

    // Try different discovery methods
    if (session.method === 'solid') {
      root = await this._discoverSolidStorage(session.webId);
    } else if (session.method === 'demo') {
      root = 'demo://storage/';
    } else {
      throw new Error(`Unknown session method: ${session.method}`);
    }

    // Cache result
    this._setCache('storageRoot', root);
    return root;
  }

  async _discoverSolidStorage(webId) {
    try {
      // Fetch WebID profile
      const response = await fetch(webId, {
        headers: { 'Accept': 'application/ld+json' }
      });

      if (!response.ok) {
        console.warn('Failed to fetch WebID, using fallback');
        return this._discoverFromRoot(webId);
      }

      const profile = await response.json();

      // Look for storage predicate
      const storage = profile['http://www.w3.org/ns/pim/space#storage']?.[0]?.['@id']
        || profile['pim:storage']?.[0]?.['@id']
        || profile['storage']?.[0]?.['@id'];

      if (storage) {
        return storage;
      }

      // Fallback to root discovery
      return await this._discoverFromRoot(webId);

    } catch (err) {
      console.error('Storage discovery error:', err);
      return this._discoverFromRoot(webId);
    }
  }

  async _discoverFromRoot(webId) {
    // Extract root from WebID
    const url = new URL(webId);
    return `${url.origin}/`;
  }

  buildURL(path, storageRoot) {
    // For demo mode with localStorage
    if (storageRoot === 'demo://storage/') {
      // Return a key for localStorage
      const cleanPath = path.startsWith('/') ? path : `/${path}`;
      return cleanPath;
    }

    // Normalize paths for real URLs
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const cleanRoot = storageRoot.endsWith('/') ? storageRoot : `${storageRoot}/`;
    return `${cleanRoot}${cleanPath.slice(1)}`;
  }

  _getCached(key) {
    const cached = this._cache.get(key);
    if (!cached) return null;

    const { value, timestamp } = cached;
    if (Date.now() - timestamp > this.CACHE_TTL) {
      this._cache.delete(key);
      return null;
    }

    return value;
  }

  _setCache(key, value) {
    this._cache.set(key, {
      value,
      timestamp: Date.now()
    });
  }

  clearCache() {
    this._cache.clear();
  }
}

export default new StorageConfig();
