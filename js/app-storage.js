/* NetraOS is online only. Account data is held in memory while the app is open
   and saved to the cloud by supabase-sync.js; it is never written to this
   browser. Only a few device preferences stay in localStorage. */
(() => {
  const SETTINGS = "netraos-settings-v1";
  const DEVICE = "netraos-device-v1";
  const accountKeys = new Set([
    "netraos-profile-v1", SETTINGS, "netraos-inventory-v1", "netraos-powerup-v1", "netraos-quests-v1", "netraos-achievements-v1",
    "netraos-currency-v1", "netraos-tax-v1", "netraos-security-audit-v1",
    "netraos-dashboard-networth-history-v1", "netraos-stats-networth-snapshots-v1",
    "netraos-in-app-notifications-v1", "netraos-notification-keys-v1"
  ]);
  // Needed before sign-in (theme) or tied to this device (the PIN verifier).
  const themeFields = ["themeMode", "accentProfile", "reduceMotion"];
  const pinFields = ["localPinSalt", "localPinHash", "localPinLength"];
  const memory = new Map();
  let owner = "", quiet = 0, onWrite = null;

  const pick = (source, fields) => Object.fromEntries(fields.filter(field => source?.[field] !== undefined).map(field => [field, source[field]]));
  function readDevice() {
    try { return JSON.parse(localStorage.getItem(DEVICE) || "null") || {}; } catch { return {}; }
  }
  function writeDevice(settings) {
    const saved = readDevice();
    const next = { ...pick(saved, themeFields), ...pick(settings, themeFields) };
    // A PIN belongs to one account; signed-out changes leave it alone.
    if (owner) Object.assign(next, { owner }, pick(settings, pinFields));
    else if (saved.owner) Object.assign(next, { owner: saved.owner }, pick(saved, pinFields));
    localStorage.setItem(DEVICE, JSON.stringify(next));
  }
  function deviceSettings() {
    const saved = readDevice();
    return { ...pick(saved, themeFields), ...(owner && saved.owner === owner ? pick(saved, pinFields) : {}) };
  }

  window.NetraStorage = Object.freeze({
    getItem(key) {
      if (!accountKeys.has(key)) return localStorage.getItem(key);
      if (memory.has(key)) return memory.get(key);
      return key === SETTINGS ? JSON.stringify(deviceSettings()) : null;
    },
    setItem(key, value) {
      if (accountKeys.has(key)) {
        memory.set(key, String(value));
        if (key === SETTINGS) { try { writeDevice(JSON.parse(value)); } catch { /* The account copy is still saved online. */ } }
      } else localStorage.setItem(key, value);
      if (!quiet) onWrite?.(key);
    },
    removeItem(key) {
      if (accountKeys.has(key)) memory.delete(key); else localStorage.removeItem(key);
    },
    isAccountKey: key => accountKeys.has(key),
    accountKeys: () => [...accountKeys],
    deviceSettings,
    setOwner(userId) { owner = String(userId || ""); },
    clearAccount() { memory.clear(); owner = ""; },
    withoutNotifying(task) { quiet += 1; try { return task(); } finally { quiet -= 1; } },
    onWrite(callback) { onWrite = callback; }
  });
})();
