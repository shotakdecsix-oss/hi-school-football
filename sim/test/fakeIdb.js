// テスト用の簡易 IndexedDB（キーの範囲検索なし）。
export function fakeIdb() {
  const dbs = new Map();
  const open = (name) => {
    const req = {};
    queueMicrotask(() => {
      const fresh = !dbs.has(name);
      if (fresh) dbs.set(name, new Map());
      const stores = dbs.get(name);
      req.result = {
        createObjectStore: (n, { keyPath }) => stores.set(n, { keyPath, rows: new Map() }),
        close() {},
        transaction() {
          const tx = { abort() { tx.aborted = true; } };
          tx.objectStore = (n) => {
            const s = stores.get(n);
            const request = (value) => { const r = {}; queueMicrotask(() => { r.result = value(); r.onsuccess?.(); }); return r; };
            return {
              getAll: () => request(() => structuredClone([...s.rows.values()])),
              get: (key) => request(() => structuredClone(s.rows.get(JSON.stringify(key)))),
              put: (v) => { s.rows.set(JSON.stringify(v[s.keyPath]), structuredClone(v)); },
              delete: (key) => { s.rows.delete(JSON.stringify(key)); },
              clear: () => { s.rows.clear(); },
            };
          };
          setTimeout(() => (tx.aborted ? tx.onabort?.() : tx.oncomplete?.()), 0);
          return tx;
        },
      };
      if (fresh) req.onupgradeneeded?.();
      req.onsuccess();
    });
    return req;
  };
  const deleteDatabase = (name) => { const req = {}; queueMicrotask(() => { dbs.delete(name); req.onsuccess?.(); }); return req; };
  return { open, deleteDatabase, dbs };
}
