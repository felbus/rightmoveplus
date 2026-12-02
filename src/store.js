// Saved data, in the extension's own storage in Chrome (chrome.storage.local): the properties
// you've hidden, and the settings (List / Grid, Land, Hide, and the price range and bedrooms a
// search had before a price band or a number of bedrooms was chosen). Rightmove can't clear this
// storage, and clearing cookies or site data doesn't either; removing the extension does.
//
// Each hidden property is its own entry, "hidden:<property number>", so two tabs hiding
// properties at once can't overwrite each other. Other open tabs hear about every change.
(() => {
  'use strict';

  const area = chrome.storage.local;
  const HIDDEN = 'hidden:';
  const SETTING = 'setting:';
  // Settings saved in the page's own storage before they moved here.
  const OLD_SETTINGS = { view: 'rmx:view', minAcres: 'rmx:minAcres', hideManual: 'rmx:hideManual' };

  const hidden = new Map(); // property number → { at, price, frequency, priceText, title, address }
  const settings = {};
  const listeners = new Set();

  const ready = (async () => {
    try {
      const all = await area.get(null);
      for (const [key, value] of Object.entries(all)) {
        if (key.startsWith(HIDDEN)) hidden.set(key.slice(HIDDEN.length), value);
        else if (key.startsWith(SETTING)) settings[key.slice(SETTING.length)] = value;
      }
      const moved = {};
      for (const [name, oldKey] of Object.entries(OLD_SETTINGS)) {
        const old = localStorage.getItem(oldKey);
        if (old == null) continue;
        if (!(name in settings)) {
          settings[name] = name === 'hideManual' ? parse(old, []) : name === 'minAcres' ? Number(old) : old;
          moved[SETTING + name] = settings[name];
        }
        localStorage.removeItem(oldKey);
      }
      if (Object.keys(moved).length) await area.set(moved);
    } catch (err) {
      console.warn('[Rightmove Plus] Couldn’t read saved settings and hidden properties.', err);
    }
  })();

  function parse(json, fallback) {
    try {
      return JSON.parse(json);
    } catch {
      return fallback;
    }
  }

  // Writes fail once the extension has been reloaded or updated under an open page.
  function save(promise) {
    return promise.catch(err => console.warn('[Rightmove Plus] Couldn’t save. Reload the page and try again.', err));
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    const ids = [];
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (key.startsWith(HIDDEN)) {
        const id = key.slice(HIDDEN.length);
        if (newValue === undefined) hidden.delete(id);
        else hidden.set(id, newValue);
        ids.push(id);
      } else if (key.startsWith(SETTING)) {
        settings[key.slice(SETTING.length)] = newValue;
      }
    }
    if (ids.length) for (const fn of listeners) fn(ids);
  });

  // `info`: what to remember about the property, from its search result.
  function hideProperty(id, info) {
    id = String(id);
    const entry = { at: Date.now(), ...info };
    hidden.set(id, entry);
    save(area.set({ [HIDDEN + id]: entry }));
    for (const fn of listeners) fn([id]);
  }

  function unhideProperty(id) {
    id = String(id);
    hidden.delete(id);
    save(area.remove(HIDDEN + id));
    for (const fn of listeners) fn([id]);
  }

  // Undo: puts a property back as it was before (`entry`, or not hidden if there's none).
  function restoreProperty(id, entry) {
    if (!entry) return unhideProperty(id);
    id = String(id);
    hidden.set(id, entry);
    save(area.set({ [HIDDEN + id]: entry }));
    for (const fn of listeners) fn([id]);
  }

  // Resolves once it's saved, e.g. before leaving the page.
  function setSetting(name, value) {
    settings[name] = value;
    return save(area.set({ [SETTING + name]: value }));
  }

  // Called with the property numbers whose hidden state changed, in this tab or another.
  const onHiddenChange = fn => listeners.add(fn);

  // ---------------------------------------------------------------------------
  // A copy of the hidden properties as a file, and loading one back.

  const FILE_KIND = 'Rightmove Plus hidden properties';

  function exportHidden() {
    const file = {
      kind: FILE_KIND,
      saved: new Date().toISOString(),
      properties: Object.fromEntries([...hidden].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))),
    };
    const blob = new Blob([JSON.stringify(file, null, 2) + '\n'], { type: 'application/json' });
    const link = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(blob),
      download: `rightmove-plus-hidden-${file.saved.slice(0, 10)}.json`,
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    return hidden.size;
  }

  // Adds the file's properties to those already hidden; ones hidden in both keep the entry
  // here. Returns how many were added.
  async function importHidden(text) {
    const file = parse(text, null);
    if (file?.kind !== FILE_KIND || !file.properties || typeof file.properties !== 'object') {
      throw new Error('This isn’t a file of hidden properties saved by Rightmove Plus.');
    }
    const added = {};
    for (const [id, entry] of Object.entries(file.properties)) {
      if (!/^\d+$/.test(id) || hidden.has(id) || !entry || typeof entry !== 'object') continue;
      added[HIDDEN + id] = { ...entry, at: Number(entry.at) || Date.now() };
    }
    const ids = Object.keys(added).map(key => key.slice(HIDDEN.length));
    if (!ids.length) return 0;
    await area.set(added);
    for (const id of ids) hidden.set(id, added[HIDDEN + id]);
    for (const fn of listeners) fn(ids);
    return ids.length;
  }

  RMX.store = { ready, hidden, settings, hideProperty, unhideProperty, restoreProperty, setSetting, onHiddenChange, exportHidden, importHidden };
})();
