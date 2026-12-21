const prefix = 'gyaruinthemix.happy.';
const preferences = new Set([prefix + 'language', prefix + 'controls']);
const resetSignal = prefix + 'reset';

// Snapshot first so deleting a key never shifts the next one out of reach.
export function resetProgress(storage) {
  const entries = [];
  let removed = 0;
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (
        !key?.startsWith(prefix) ||
        preferences.has(key) ||
        key === resetSignal
      )
        continue;
      const value = storage.getItem(key);
      if (value !== null) entries.push([key, value]);
    }
    for (const [key] of entries) {
      storage.removeItem(key);
      removed++;
      if (storage.getItem(key) !== null) throw new Error('Removal failed');
    }
  } catch {
    // Restore what was removed if the browser stopped accepting writes.
    for (let i = 0; i < removed; i++) {
      const [key, value] = entries[i];
      try {
        if (storage.getItem(key) === null) storage.setItem(key, value);
      } catch {}
    }
    return false;
  }
  // Some browsers allow deletion but block writes. A failed notification
  // must not roll back a completed reset.
  try {
    storage.setItem(resetSignal, '1');
    storage.removeItem(resetSignal);
  } catch {}
  return true;
}

export function installReset(storage, restart) {
  const $ = (id) => document.getElementById(id);
  const trigger = $('garage-reset-trigger');
  const button = $('hard-reset');
  const dialog = $('reset-dialog');
  let taps = 0;
  let started = 0;
  function hide() {
    taps = 0;
    button.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  }
  trigger.addEventListener('click', () => {
    const now = performance.now();
    if (!taps || now - started > 5000) {
      taps = 0;
      started = now;
    }
    if (++taps === 5) {
      trigger.setAttribute('aria-expanded', 'true');
      button.hidden = false;
    }
  });
  $('garage-dialog').addEventListener('close', hide);
  button.addEventListener('click', () => {
    $('reset-failed').hidden = true;
    dialog.showModal();
    $('reset-cancel').focus();
  });
  $('reset-cancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    hide();
    trigger.focus();
  });
  $('reset-confirm').addEventListener('click', () => {
    if (!dialog.open) return;
    if (resetProgress(storage)) restart();
    else $('reset-failed').hidden = false;
  });
  window.addEventListener('storage', (event) => {
    if (
      event.storageArea === storage &&
      event.key === resetSignal &&
      event.newValue === null
    )
      restart();
  });
}
