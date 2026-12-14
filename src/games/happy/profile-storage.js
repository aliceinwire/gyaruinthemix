export function profileStorage(storage, prefix) {
  const values = new Map();
  const unsaved = new Set();
  function read(key) {
    if (unsaved.has(key)) return values.get(key);
    try {
      const value = storage?.getItem(prefix + key);
      if (storage && value == null) values.delete(key);
      if (value != null) values.set(key, value);
    } catch {}
    return values.get(key);
  }
  // Irreversible actions must not become visible only in this tab's cache.
  function commit(key, value) {
    if (!storage) return false;
    try {
      storage.setItem(prefix + key, value);
    } catch {
      return false;
    }
    values.set(key, value);
    unsaved.delete(key);
    return true;
  }
  function write(key, value) {
    if (commit(key, value)) return;
    values.set(key, value);
    unsaved.add(key);
  }
  function keys(start) {
    const result = new Set(
      [...values.keys()].filter((key) => key.startsWith(start)),
    );
    try {
      for (let i = 0; i < (storage?.length ?? 0); i++) {
        const key = storage.key(i);
        if (key?.startsWith(prefix + start))
          result.add(key.slice(prefix.length));
      }
    } catch {}
    return [...result];
  }
  return { read, write, commit, keys };
}
