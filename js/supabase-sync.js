/* Supabase Auth and online storage for the NetraOS browser app. */
(() => {
  const config = window.NETRAOS_SUPABASE_CONFIG;
  const sdk = window.supabase;
  const storage = window.NetraStorage;
  if (!config?.url || !config?.publishableKey || !sdk?.createClient || !storage) {
    window.NetraSupabase = { enabled: false, error: "Supabase configuration or SDK did not load." };
    return;
  }

  // Migrate an active session from the previous tab-only storage to persistent
  // browser storage so deploying this change does not sign out current users.
  try {
    const projectRef = new URL(config.url).hostname.split(".")[0];
    const authStorageKey = `sb-${projectRef}-auth-token`;
    const tabSession = sessionStorage.getItem(authStorageKey);
    if (!localStorage.getItem(authStorageKey) && tabSession) localStorage.setItem(authStorageKey, tabSession);
    if (tabSession) sessionStorage.removeItem(authStorageKey);
  } catch { /* Supabase will report unavailable storage if the browser blocks it. */ }

  const client = sdk.createClient(config.url, config.publishableKey, {
    // Keep auth across page reloads and new tabs in this browser.
    auth: {
      persistSession: true, storage: window.localStorage, autoRefreshToken: true, detectSessionInUrl: true,
      experimental: { passkey: true }
    }
  });
  const confirmationRedirectUrl = () => {
    const url = new URL(config.authRedirectUrl || `${location.origin}${location.pathname}`, location.href);
    url.searchParams.set("auth", "confirm");
    return url.toString();
  };
  const passwordRecoveryRedirectUrl = () => {
    const url = new URL(config.authRedirectUrl || `${location.origin}${location.pathname}`, location.href);
    url.searchParams.set("auth", "recovery");
    url.hash = "";
    return url.toString();
  };
  const keys = {
    profile: "netraos-profile-v1", settings: "netraos-settings-v1", inventory: "netraos-inventory-v1",
    power: "netraos-powerup-v1", quests: "netraos-quests-v1", achievements: "netraos-achievements-v1",
    currency: "netraos-currency-v1", tax: "netraos-tax-v1", audit: "netraos-security-audit-v1",
    consent: "netraos-cookie-consent-v1",
    netWorthHistory: "netraos-dashboard-networth-history-v1", netWorthSnapshots: "netraos-stats-networth-snapshots-v1",
    notifications: "netraos-in-app-notifications-v1", notificationKeys: "netraos-notification-keys-v1"
  };
  // Small lists without a table of their own travel in the settings row.
  const settingsExtras = ["netWorthHistory", "netWorthSnapshots", "notifications", "notificationKeys"];
  const local = key => { try { return JSON.parse(storage.getItem(key) || "null"); } catch { return null; } };
  const write = (key, value) => storage.setItem(key, JSON.stringify(value));
  // Keys an earlier, browser-saving release had changed but not yet uploaded.
  let legacyDirtyKeys = new Set();
  const now = () => new Date().toISOString();
  const currentUser = async () => (await client.auth.getSession()).data.session?.user || null;
  const PAGE_SIZE = 1000;
  const WRITE_CHUNK = 100;
  let syncTimer = 0;
  let wipingCloudData = false;
  let activeUserId = "";
  let saveState = "saved";
  let lastSyncErrorNotice = 0;

  function reportSyncError(error) {
    console.warn("NetraOS sync will retry:", error?.message || error);
    if (Date.now() - lastSyncErrorNotice > 60000) {
      lastSyncErrorNotice = Date.now();
      window.dispatchEvent(new CustomEvent("netraos-sync-error"));
    }
  }

  // Only one pull or push may run at a time, across every tab of this browser.
  // Otherwise a slow pull could put back values that a newer push just replaced.
  let syncTail = Promise.resolve();
  function exclusive(task) {
    const run = syncTail.then(() => navigator.locks?.request ? navigator.locks.request("netraos-cloud-sync", task) : task());
    syncTail = run.catch(() => {});
    return run;
  }

  // ---- Fingerprints -------------------------------------------------------
  // Each synced value keeps a fingerprint of the version this browser last saw
  // in the cloud. Comparing local and cloud copies against it shows which side
  // changed. Keys are sorted because Postgres jsonb does not preserve order.
  function canonical(value) {
    if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
    if (value && typeof value === "object") {
      return `{${Object.keys(value).filter(key => value[key] !== undefined).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
    }
    return JSON.stringify(value ?? null);
  }
  function fingerprint(value) {
    const text = canonical(value);
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let index = 0; index < text.length; index += 1) {
      const code = text.charCodeAt(index);
      a = Math.imul(a ^ code, 2654435761);
      b = Math.imul(b ^ code, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return `${(b >>> 0).toString(36)}-${(a >>> 0).toString(36)}`;
  }
  const emptyFingerprint = fingerprint(null);

  // What this tab last saw in the cloud. Kept in memory with the data itself.
  const sessionMeta = new Map();
  const readMeta = (userId, name) => sessionMeta.get(`${userId}-${name}`) ?? null;
  const writeMeta = (userId, name, value) => { sessionMeta.set(`${userId}-${name}`, value); };
  // Older releases stored only a list of IDs; those have a null fingerprint.
  function readBaseline(userId, table) {
    const saved = readMeta(userId, table);
    if (Array.isArray(saved)) return new Map(saved.map(id => [String(id), null]));
    return new Map(Object.entries(saved || {}));
  }
  const saveBaseline = (userId, table, baseline) => writeMeta(userId, table, Object.fromEntries(baseline));
  const isActiveAccount = userId => Boolean(activeUserId) && activeUserId === String(userId);
  const isoTime = value => { const time = Date.parse(value || ""); return Number.isFinite(time) ? new Date(time).toISOString() : ""; };

  // ---- Lists of records ---------------------------------------------------
  const detailsOr = recover => row => row.details && typeof row.details === "object" && row.details.id !== undefined ? row.details : recover(row);
  const planTable = field => ({
    key: keys.power, field, id: item => String(item.id),
    toRow: item => ({ id: String(item.id), name: item.name || "", amount: Number(item.amount || 0), notes: item.notes || "", category: item.category || "", month: item.month || item.date?.slice(0, 7) || item.expectedDate?.slice(0, 7) || "", details: item, created_at: item.createdAt || now() }),
    fromRow: detailsOr(row => ({ id: row.id, name: row.name, amount: Number(row.amount), notes: row.notes, category: row.category, month: row.month }))
  });
  const auditId = item => `${isoTime(item.at)}|${item.action || ""}`;
  const recordTables = {
    entries: {
      key: keys.inventory, id: item => String(item.id),
      toRow: item => ({
        id: String(item.id), type: item.type === "liability" ? "liability" : "asset", name: item.name || "", category: item.category || "",
        amount: Number(item.amount || 0), notes: item.notes || "", mobile_money_type: item.mobileType || null,
        mobile_money_reference: item.mobileReference || null, details: item, created_at: item.createdAt || now()
      }),
      fromRow: detailsOr(row => ({ id: row.id, type: row.type, name: row.name, category: row.category, amount: Number(row.amount), notes: row.notes, mobileType: row.mobile_money_type || "", mobileReference: row.mobile_money_reference || "" }))
    },
    incomes: planTable("incomes"),
    budget_lines: planTable("budgets"),
    spending: planTable("spending"),
    goals: {
      key: keys.quests, id: item => String(item.id),
      toRow: item => ({
        id: String(item.id), name: item.name || "", current_amount: Number(item.current || 0), target_amount: Number(item.target || 0),
        category: item.category || null, tier: item.tier || null, deadline: item.deadline || null, start_amount: Number(item.startAmount || 0), details: item, created_at: item.createdAt || now()
      }),
      fromRow: detailsOr(row => ({ id: row.id, name: row.name, current: Number(row.current_amount), target: Number(row.target_amount), category: row.category, tier: row.tier, deadline: row.deadline, startAmount: Number(row.start_amount) }))
    },
    achievements: {
      key: keys.achievements, column: "badge_id", id: item => String(item),
      toRow: item => ({ badge_id: String(item) }), fromRow: row => row.badge_id
    },
    audit_log: {
      key: keys.audit, id: auditId,
      toRow: item => ({ id: auditId(item), action: String(item.action || "Activity"), occurred_at: isoTime(item.at) || now() }),
      fromRow: row => ({ action: row.action, at: isoTime(row.occurred_at) }),
      // Same order and limit the app uses for its own security history.
      arrange: items => items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 2000)
    }
  };

  // Returns null when nothing is stored, which must never be read as "the user
  // deleted every record".
  function readRecords(table) {
    const spec = recordTables[table];
    const stored = local(spec.key);
    const items = spec.field ? stored?.[spec.field] : stored;
    if (!Array.isArray(items)) return null;
    if (table === "achievements") return items.filter(item => typeof item === "string");
    const valid = items.filter(item => item && typeof item === "object");
    const lacksId = item => item.id === undefined || item.id === null || item.id === "";
    if (table !== "audit_log" && valid.some(lacksId)) {
      valid.filter(lacksId).forEach(item => { item.id = crypto.randomUUID(); });
      writeRecords(table, valid);
    }
    return valid;
  }

  function writeRecords(table, items) {
    const spec = recordTables[table];
    // Leave the other plan lists absent if they are absent: see readRecords.
    storage.withoutNotifying(() => write(spec.key, spec.field ? { ...(local(spec.key) || {}), [spec.field]: items } : items));
  }

  const isUntouchedStarterQuest = item => item.id === "emergency-fund" && !Number(item.current) && !Number(item.target);

  // Compares this browser's records with the last synced version. No network.
  function localRecordChanges(userId, table) {
    const items = readRecords(table);
    if (!items) return { edited: [], deleted: [] };
    const spec = recordTables[table], baseline = readBaseline(userId, table);
    const legacyDirty = legacyDirtyKeys.has(spec.key);
    const present = new Set();
    const edited = items.filter(item => {
      const id = spec.id(item);
      present.add(id);
      if (!baseline.has(id)) return true;
      const base = baseline.get(id);
      return base === null ? legacyDirty : base !== fingerprint(item);
    });
    return { edited, deleted: [...baseline.keys()].filter(id => !present.has(id)) };
  }

  // Merges cloud rows into this browser one record at a time:
  //  - changed on one side only: that side wins
  //  - changed on both sides: the local edit wins and is uploaded
  //  - deleted on either side: the deletion wins
  function mergeRecords(userId, table, rows, { accountHasData = false } = {}) {
    const spec = recordTables[table], column = spec.column || "id";
    const derived = readMeta(userId, "derived") || {};
    let items = readRecords(table), baseline = readBaseline(userId, table);
    // The app creates an empty starter quest whenever none are stored. It must
    // not stand in for an existing account's real list.
    if (table === "goals" && items?.length === 1 && isUntouchedStarterQuest(items[0]) && !baseline.has("emergency-fund")
      && (accountHasData || baseline.size || rows.length)) items = null;
    if (!items) baseline = new Map();
    const edited = new Set((items ? localRecordChanges(userId, table).edited : []).map(spec.id));
    const remote = new Map(rows.map(row => [String(row[column]), row]));
    const mine = new Map((items || []).map(item => [spec.id(item), item]));
    const next = new Map(), uploads = [], deletes = [];
    let merged = [], changed = !items || mine.size !== items.length;

    for (const [id, item] of mine) {
      const row = remote.get(id), base = baseline.get(id);
      if (!row) {
        if (baseline.has(id)) { changed = true; continue; }
        merged.push(item);
        uploads.push(item);
        continue;
      }
      const mineNow = fingerprint(item), theirItem = spec.fromRow(row), theirs = fingerprint(theirItem);
      if (mineNow === theirs) { merged.push(item); next.set(id, theirs); continue; }
      // Automatic daily interest is not a user edit, so it never beats one.
      const onlyGrowth = table === "entries" && derived[id] === mineNow && base !== theirs;
      if (baseline.has(id) && edited.has(id) && !onlyGrowth) {
        merged.push(item);
        uploads.push(item);
        next.set(id, base);
      } else {
        merged.push(theirItem);
        next.set(id, theirs);
        changed = true;
      }
    }
    for (const [id, row] of remote) {
      if (mine.has(id)) continue;
      if (baseline.has(id)) { deletes.push(id); next.set(id, baseline.get(id)); continue; }
      const item = spec.fromRow(row);
      merged.push(item);
      next.set(id, fingerprint(item));
      changed = true;
    }
    if (spec.arrange) merged = spec.arrange(merged);
    if (changed) writeRecords(table, merged);
    saveBaseline(userId, table, next);
    return { changed, uploads, deletes };
  }

  // ---- Single-row tables --------------------------------------------------
  // These merge field by field, so a theme change on one device and a payday
  // change on another both survive. "whole" tables are replaced as a unit.
  const profileFields = row => ({
    name: row.name || "", email: row.email || "", username: row.username || "", phone: row.phone_number || "", sex: row.sex || "",
    dateOfBirth: row.date_of_birth || "", image: row.avatar_data || "", termsVersion: row.terms_version || "", termsAcceptedAt: isoTime(row.terms_accepted_at)
  });
  const pinFields = ["localPinSalt", "localPinHash", "localPinLength"];
  const singleTables = {
    user_profiles: {
      key: keys.profile,
      read: () => {
        const profile = local(keys.profile);
        return profile && profileFields({ ...profile, phone_number: profile.phone, date_of_birth: profile.dateOfBirth, avatar_data: profile.image, terms_version: profile.termsVersion, terms_accepted_at: profile.termsAcceptedAt });
      },
      fromRows: rows => rows[0] ? profileFields(rows[0]) : null,
      store: value => write(keys.profile, { ...(local(keys.profile) || {}), ...value }),
      toRows: (value, user) => [{
        name: value.name || user.user_metadata?.full_name || "", email: user.email || value.email || "", username: value.username || "",
        phone_number: value.phone || null, sex: value.sex || null, date_of_birth: value.dateOfBirth || null, avatar_data: value.image || null,
        terms_version: value.termsVersion || user.user_metadata?.terms_version || null,
        terms_accepted_at: value.termsAcceptedAt || user.user_metadata?.terms_accepted_at || null
      }]
    },
    user_settings: {
      key: keys.settings,
      read: () => {
        const settings = local(keys.settings);
        if (!settings) return null;
        const shared = { ...settings };
        pinFields.forEach(field => delete shared[field]);
        for (const name of settingsExtras) { const value = local(keys[name]); if (value) shared[name] = value; }
        return shared;
      },
      fromRows: rows => rows[0] ? { ...(rows[0].settings || {}) } : null,
      // The device PIN verifier never leaves this browser.
      store: value => {
        const saved = local(keys.settings) || {}, settings = { ...value };
        for (const name of settingsExtras) {
          if (settings[name]) write(keys[name], settings[name]);
          delete settings[name];
        }
        write(keys.settings, { ...settings, localPinSalt: saved.localPinSalt || "", localPinHash: saved.localPinHash || "", localPinLength: saved.localPinLength || 4 });
      },
      toRows: value => [{ settings: value }]
    },
    currency_rates: {
      key: keys.currency, column: "currency_code",
      read: () => {
        const currency = local(keys.currency);
        if (!currency) return null;
        const rates = Object.entries(currency.rates || { KES: 1 }).filter(([, rate]) => Number(rate) > 0);
        return { active: currency.active || "KES", ...Object.fromEntries(rates.map(([code, rate]) => [`rate:${code}`, Number(rate)])) };
      },
      fromRows: rows => rows.length ? {
        active: rows.find(row => row.is_active)?.currency_code || "KES",
        ...Object.fromEntries(rows.map(row => [`rate:${row.currency_code}`, Number(row.rate_value)]))
      } : null,
      store: value => write(keys.currency, { active: value.active, rates: Object.fromEntries(Object.entries(value).filter(([field]) => field.startsWith("rate:")).map(([field, rate]) => [field.slice(5), rate])) }),
      toRows: value => Object.entries(value).filter(([field]) => field.startsWith("rate:")).map(([field, rate]) => ({ currency_code: field.slice(5), rate_value: rate, is_active: field.slice(5) === value.active }))
    },
    tax_profile: {
      key: keys.tax, whole: true,
      read: () => local(keys.tax),
      fromRows: rows => rows[0] ? (rows[0].details?.mode ? rows[0].details : { mode: rows[0].mode, value: Number(rows[0].value) }) : null,
      store: value => write(keys.tax, value),
      toRows: value => [{ mode: value.mode === "net" ? "net" : "gross", value: Number(value.value || 0), details: value }]
    },
    // After user_settings: restoring a choice needs the synced notice version.
    consents: {
      key: keys.consent, whole: true,
      read: () => { const consent = local(keys.consent); return consent && { analytics: Boolean(consent.analytics), savedAt: isoTime(consent.savedAt) }; },
      fromRows: rows => rows[0] ? { analytics: Boolean(rows[0].analytics), savedAt: isoTime(rows[0].saved_at) } : null,
      store: value => {
        const version = [local(keys.settings)?.cookieConsentVersion, local(keys.consent)?.version]
          .find(candidate => Number.isInteger(candidate) && candidate > 0) || window.NETRAOS_COOKIE_CONSENT_VERSION || 1;
        write(keys.consent, { necessary: true, analytics: value.analytics, version, savedAt: value.savedAt || null });
      },
      toRows: value => [{ necessary: true, analytics: value.analytics, saved_at: value.savedAt || null }]
    }
  };
  const fieldsOf = (spec, value) => spec.whole ? { value } : value;
  const fieldFingerprints = fields => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined).map(([field, value]) => [field, fingerprint(value)]));
  const readFieldBaseline = (userId, table) => { const saved = readMeta(userId, table); return saved && !Array.isArray(saved) ? saved : null; };
  const isBlank = value => value === undefined || value === null || value === "";

  function singleHasChanges(userId, table) {
    const spec = singleTables[table], value = spec.read();
    if (!value) return false;
    const base = readFieldBaseline(userId, table);
    if (!base) return true;
    const mine = fieldFingerprints(fieldsOf(spec, value));
    return [...new Set([...Object.keys(base), ...Object.keys(mine)])].some(field => (mine[field] || emptyFingerprint) !== (base[field] || emptyFingerprint));
  }

  function mergeSingle(userId, table, rows) {
    const spec = singleTables[table], mineValue = spec.read(), theirValue = spec.fromRows(rows);
    if (!theirValue) return { changed: false, upload: singleHasChanges(userId, table) ? mineValue : null };
    const base = readFieldBaseline(userId, table);
    const theirs = fieldsOf(spec, theirValue);
    const mine = mineValue ? fieldsOf(spec, mineValue) : {};
    const dirty = legacyDirtyKeys.has(spec.key);
    const result = {};
    let changed = !mineValue, pending = false;
    for (const field of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const mineNow = fingerprint(mine[field]), theirsNow = fingerprint(theirs[field]);
      const edited = Boolean(mineValue) && (base ? mineNow !== (base[field] || emptyFingerprint) : !isBlank(mine[field]) && (dirty || theirs[field] === undefined));
      const value = edited ? mine[field] : theirs[field];
      if (value !== undefined) result[field] = value;
      if (mineNow !== theirsNow) { if (edited) pending = true; else changed = true; }
    }
    const merged = spec.whole ? result.value : result;
    if (changed) storage.withoutNotifying(() => spec.store(merged));
    writeMeta(userId, table, fieldFingerprints(theirs));
    return { changed, upload: pending ? merged : null };
  }

  // ---- Cloud reads and writes ---------------------------------------------
  const allTables = [...Object.keys(singleTables), ...Object.keys(recordTables)];
  const pendingTables = userId => [
    ...Object.keys(singleTables).filter(table => singleHasChanges(userId, table)),
    ...Object.keys(recordTables).filter(table => { const { edited, deleted } = localRecordChanges(userId, table); return edited.length || deleted.length; })
  ];

  async function readTable(table, userId) {
    const column = recordTables[table] ? recordTables[table].column || "id" : singleTables[table].column;
    const rows = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      let query = client.from(table).select("*").eq("user_id", userId).is("deleted_at", null);
      if (column) query = query.order(column, { ascending: true });
      const { data, error } = await query.range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < PAGE_SIZE) return rows;
    }
  }

  async function upsertRows(table, rows, userId, column) {
    for (let from = 0; from < rows.length; from += WRITE_CHUNK) {
      const payload = rows.slice(from, from + WRITE_CHUNK).map(row => ({ ...row, user_id: userId, updated_at: now(), deleted_at: null }));
      const { error } = await client.from(table).upsert(payload, { onConflict: column ? `user_id,${column}` : "user_id" });
      if (error) throw error;
    }
  }

  async function markDeleted(table, ids, userId, column) {
    for (let from = 0; from < ids.length; from += WRITE_CHUNK) {
      const { error } = await client.from(table).update({ deleted_at: now(), updated_at: now() }).eq("user_id", userId).in(column, ids.slice(from, from + WRITE_CHUNK));
      if (error) throw error;
    }
  }

  // Network calls take time; stop if the account changed or is being erased.
  function assertStillCurrent(userId) {
    if (wipingCloudData || !isActiveAccount(userId)) throw Object.assign(new Error("Sync stopped because the active account changed."), { syncCancelled: true });
  }

  async function pushTable(table, user) {
    const rows = await readTable(table, user.id);
    assertStillCurrent(user.id);
    if (singleTables[table]) {
      const spec = singleTables[table];
      const { changed, upload } = mergeSingle(user.id, table, rows);
      if (upload) {
        const payload = spec.toRows(upload, user);
        await upsertRows(table, payload, user.id, spec.column);
        if (spec.column) {
          const kept = new Set(payload.map(row => String(row[spec.column])));
          await markDeleted(table, rows.map(row => String(row[spec.column])).filter(id => !kept.has(id)), user.id, spec.column);
        }
        writeMeta(user.id, table, fieldFingerprints(fieldsOf(spec, upload)));
      }
      return changed;
    }
    const spec = recordTables[table], column = spec.column || "id";
    const { changed, uploads, deletes } = mergeRecords(user.id, table, rows);
    if (uploads.length || deletes.length) {
      const sent = uploads.map(item => [spec.id(item), fingerprint(item)]);
      await upsertRows(table, uploads.map(spec.toRow), user.id, column);
      await markDeleted(table, deletes, user.id, column);
      const baseline = readBaseline(user.id, table);
      sent.forEach(([id, value]) => baseline.set(id, value));
      deletes.forEach(id => baseline.delete(id));
      saveBaseline(user.id, table, baseline);
    }
    return changed;
  }

  async function runPush() {
    if (wipingCloudData) return false;
    const user = await currentUser();
    if (!user || wipingCloudData || !isActiveAccount(user.id)) return false;
    let changed = false, failure = null;
    for (const table of pendingTables(user.id)) {
      try { changed = await pushTable(table, user) || changed; }
      catch (error) {
        if (error.syncCancelled) return false;
        failure ||= error; // One rejected table must not hold back the others.
      }
    }
    if (changed) window.dispatchEvent(new CustomEvent("netraos-cloud-refresh"));
    if (failure) throw failure;
    if (!pendingTables(user.id).length) finishLegacyImport();
    return true;
  }

  function setSaveState(state) {
    if (saveState === state) return;
    saveState = state;
    window.dispatchEvent(new CustomEvent("netraos-save-state", { detail: { state } }));
  }
  const isConnectionError = error => navigator.onLine === false || error?.status === 0 || error?.status >= 500
    || /failed to fetch|fetch failed|networkerror|network request|load failed|timed? ?out/i.test(String(error?.message || error));

  let queuedPush = null, retryTimer = 0;
  function pushSnapshot() {
    if (wipingCloudData) return Promise.resolve(false);
    if (!queuedPush) {
      const run = exclusive(async () => {
        queuedPush = null;
        const userId = activeUserId;
        if (!userId || !pendingTables(userId).length) return runPush();
        setSaveState("saving");
        try {
          const result = await runPush();
          if (!activeUserId) return result;
          if (pendingTables(activeUserId).length) schedulePush(); else setSaveState("saved");
          return result;
        } catch (error) {
          setSaveState(isConnectionError(error) ? "unreachable" : "failed");
          clearTimeout(retryTimer);
          retryTimer = setTimeout(() => { pushSnapshot().catch(reportSyncError); }, 5000);
          throw error;
        }
      });
      queuedPush = run;
      run.catch(() => {}).then(() => { if (queuedPush === run) queuedPush = null; });
    }
    return queuedPush;
  }

  const fetchAccount = async userId => Object.fromEntries(await Promise.all(allTables.map(async table => [table, await readTable(table, userId)])));
  const accountHasRecords = data => allTables.some(table => !["user_profiles", "audit_log", "consents"].includes(table) && data[table].length);

  function applyAccount(userId, data) {
    const accountHasData = accountHasRecords(data);
    let changed = false;
    for (const table of Object.keys(singleTables)) changed = mergeSingle(userId, table, data[table]).changed || changed;
    for (const table of Object.keys(recordTables)) changed = mergeRecords(userId, table, data[table], { accountHasData }).changed || changed;
    return changed;
  }

  async function refreshFromCloud() {
    const user = await currentUser();
    if (!user || wipingCloudData || !isActiveAccount(user.id)) return;
    const data = await fetchAccount(user.id);
    if (wipingCloudData || !isActiveAccount(user.id)) return;
    if (applyAccount(user.id, data)) window.dispatchEvent(new CustomEvent("netraos-cloud-refresh"));
  }

  function schedulePush() {
    if (wipingCloudData) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => pushSnapshot().catch(reportSyncError), 150);
  }

  // ---- Opening and closing an account -------------------------------------
  function endSession() {
    if (syncTimer) clearTimeout(syncTimer);
    clearTimeout(retryTimer);
    syncTimer = 0;
    activeUserId = "";
    saveState = "saved";
    sessionMeta.clear();
    legacyDirtyKeys = new Set();
    finishLegacyImport = () => {};
    storage.clearAccount();
    sessionStorage.removeItem("netraos-upload-asked");
    window.dispatchEvent(new CustomEvent("netraos-session-ended"));
  }

  // Earlier releases saved records in this browser, possibly not yet uploaded.
  // Find copies that belong to this account. Nothing here changes the disk.
  const disk = key => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };
  const backupPrefix = "netraos-migration-backup-", baselinePrefix = "netraos-sync-baseline-v1-";
  const listOf = (snapshot, spec) => { const value = spec.field ? snapshot?.[spec.key]?.[spec.field] : snapshot?.[spec.key]; return Array.isArray(value) ? value : null; };
  function findLegacyCopy(user) {
    const userId = String(user.id), email = String(user.email || "").trim().toLowerCase();
    const emailOf = snapshot => String(snapshot?.[keys.profile]?.email || "").trim().toLowerCase();
    const snapshots = [], remove = [], priorIds = new Set([userId]);
    const main = Object.fromEntries(storage.accountKeys().map(key => [key, disk(key)]).filter(([, value]) => value !== null));
    const activeId = localStorage.getItem("netraos-active-cloud-account-v1");
    if (Object.keys(main).length && (emailOf(main) ? emailOf(main) === email : activeId === userId)) {
      snapshots.push(main);
      remove.push(...Object.keys(main), "netraos-sync-dirty-v1", "netraos-active-cloud-account-v1");
      if (activeId) priorIds.add(activeId);
    }
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(backupPrefix)) continue;
      const snapshot = disk(key), savedFor = key.slice(backupPrefix.length);
      if (snapshot && (savedFor === userId || (email && emailOf(snapshot) === email))) { snapshots.push(snapshot); remove.push(key); priorIds.add(savedFor); }
    }
    if (!snapshots.length) return null;
    let declined = false;
    for (const id of priorIds) {
      declined ||= localStorage.getItem(`netraos-migration-declined-${id}`) === "1" || Boolean(disk(`${baselinePrefix}${id}-held`)?.length);
      remove.push(`netraos-migration-declined-${id}`);
      for (let index = 0; index < localStorage.length; index += 1) { const key = localStorage.key(index); if (key?.startsWith(`${baselinePrefix}${id}-`)) remove.push(key); }
    }
    const hasRecords = snapshots.some(snapshot => Object.entries(recordTables).some(([table, spec]) => !["achievements", "audit_log"].includes(table)
      && (listOf(snapshot, spec) || []).some(item => item && !(table === "goals" && isUntouchedStarterQuest(item)))));
    return { snapshots, remove, declined, hasRecords, dirty: snapshots[0] === main ? Object.keys(disk("netraos-sync-dirty-v1") || {}) : [] };
  }

  // Load that copy into memory beside what it had last synced, so the normal
  // merge uploads only changes the cloud does not have yet.
  let finishLegacyImport = () => {};
  function loadLegacyCopy(userId, legacy, data, uploadAgreed) {
    const [first, ...others] = legacy.snapshots;
    storage.withoutNotifying(() => Object.entries(first).forEach(([key, value]) => { if (value !== null && storage.isAccountKey(key)) write(key, value); }));
    legacyDirtyKeys = new Set(legacy.dirty);
    for (const table of allTables) {
      const saved = disk(`${baselinePrefix}${userId}-${table}`);
      if (!saved) continue;
      if (!uploadAgreed || singleTables[table]) { writeMeta(userId, table, saved); continue; }
      // The user agreed to upload these, so a record the cloud lacks is missing
      // there, not deleted on another device.
      const column = recordTables[table].column || "id", inCloud = new Set(data[table].map(row => String(row[column])));
      const known = Array.isArray(saved) ? saved.map(id => [String(id), null]) : Object.entries(saved);
      writeMeta(userId, table, Object.fromEntries(known.filter(([id]) => inCloud.has(id))));
    }
    for (const snapshot of others) {
      for (const [table, spec] of Object.entries(recordTables)) {
        const items = readRecords(table) || [], present = new Set(items.map(spec.id)), baseline = readBaseline(userId, table);
        const missing = (listOf(snapshot, spec) || []).filter(item => item && !present.has(spec.id(item)) && !baseline.has(spec.id(item)));
        if (missing.length) writeRecords(table, [...items, ...missing]);
      }
    }
    // Runs only after a push leaves nothing unsaved: the cloud has it all.
    finishLegacyImport = () => {
      legacy.remove.forEach(key => localStorage.removeItem(key));
      legacyDirtyKeys = new Set();
      finishLegacyImport = () => {};
    };
  }

  async function openAccount(user) {
    const userId = String(user.id);
    const metadataProfile = { name: user.user_metadata?.full_name || "", email: user.email || "", username: "", phone: user.user_metadata?.phone_number || "", termsVersion: user.user_metadata?.terms_version || "", termsAcceptedAt: user.user_metadata?.terms_accepted_at || "" };
    const data = await fetchAccount(userId);
    if (wipingCloudData) throw new Error("This account is being cleared.");
    // Anything in memory predates sign-in. The cloud is the only source.
    if (syncTimer) clearTimeout(syncTimer);
    sessionMeta.clear();
    legacyDirtyKeys = new Set();
    finishLegacyImport = () => {};
    storage.clearAccount();
    storage.setOwner(userId);
    activeUserId = userId;

    const legacy = findLegacyCopy(user), cloudIsEmpty = !accountHasRecords(data);
    if (legacy) {
      const mustAsk = legacy.hasRecords && (cloudIsEmpty || legacy.declined);
      const declinedKey = `netraos-migration-declined-${userId}`, askedKey = "netraos-upload-asked";
      // After a Cancel, ask again at the next sign-in rather than on every reload.
      const askedAlready = mustAsk && sessionStorage.getItem(askedKey) === userId;
      const upload = !mustAsk || (!askedAlready && window.confirm("This browser has NetraOS records that are not in your online account. NetraOS now works online only. Upload them to your account? If you choose Cancel they stay in this browser, but you won't see them in the app."));
      if (upload) loadLegacyCopy(userId, legacy, data, mustAsk);
      else { localStorage.setItem(declinedKey, "1"); sessionStorage.setItem(askedKey, userId); }
    }

    applyAccount(userId, data);
    const activeProfile = { ...metadataProfile, ...(local(keys.profile) || {}), id: user.id, email: user.email || local(keys.profile)?.email || "" };
    delete activeProfile.passwordHash;
    delete activeProfile.passwordSalt;
    delete activeProfile.passwordIterations;
    storage.withoutNotifying(() => write(keys.profile, activeProfile));
  }

  window.NetraSupabase = {
    enabled: true, client,
    signUp: (email, password, metadata) => client.auth.signUp({ email, password, options: { data: metadata, emailRedirectTo: confirmationRedirectUrl() } }),
    signIn: (email, password) => client.auth.signInWithPassword({ email, password }),
    signInWithPasskey: () => client.auth.signInWithPasskey(),
    registerPasskey: () => client.auth.registerPasskey(),
    listPasskeys: () => client.auth.passkey.list(),
    deletePasskey: passkeyId => client.auth.passkey.delete({ passkeyId }),
    get passkeySupported() { return typeof client.auth.signInWithPasskey === "function" && typeof client.auth.registerPasskey === "function"; },
    signInWithGoogle: redirectTo => client.auth.signInWithOAuth({ provider: "google", options: { redirectTo } }),
    signInWithFacebook: redirectTo => client.auth.signInWithOAuth({ provider: "facebook", options: { redirectTo } }),
    signInWithApple: redirectTo => client.auth.signInWithOAuth({ provider: "apple", options: { redirectTo } }),
    signInWithFacebook: redirectTo => client.auth.signInWithOAuth({ provider: "facebook", options: { redirectTo } }),
    acceptTerms: metadata => client.auth.updateUser({ data: metadata }),
    resetPassword: email => client.auth.resetPasswordForEmail(email, { redirectTo: passwordRecoveryRedirectUrl() }),
    updatePassword: password => client.auth.updateUser({ password }),
    signOut: options => client.auth.signOut(options),
    getSession: () => client.auth.getSession(), getUser: currentUser,
    bootstrap: async () => {
      const user = await currentUser();
      if (!user) return null;
      await exclusive(() => openAccount(user));
      await pushSnapshot().catch(reportSyncError);
      if (!window.__netraSyncInterval) {
        window.__netraSyncInterval = window.setInterval(async () => {
          if (!navigator.onLine || wipingCloudData) return;
          try {
            const activeUser = await currentUser();
            if (!activeUser || !isActiveAccount(activeUser.id)) return;
            if (pendingTables(activeUser.id).length) await pushSnapshot();
            else await exclusive(refreshFromCloud);
          } catch (error) { reportSyncError(error); }
        }, 30000);
      }
      return local(keys.profile);
    },
    saveProfile: async profile => { write(keys.profile, profile); await pushSnapshot(); },
    // Daily interest changes balances without the user. Remember the result so
    // it cannot overwrite a real edit made on another device.
    noteAutomaticGrowth: (before, after) => {
      const userId = activeUserId;
      if (!userId) return;
      const baseline = readBaseline(userId, "entries"), derived = readMeta(userId, "derived") || {};
      const previous = new Map(before.map(item => [String(item.id), fingerprint(item)]));
      const next = {};
      for (const item of after) {
        const id = String(item.id), was = previous.get(id);
        if (was && (was === baseline.get(id) || was === derived[id])) next[id] = fingerprint(item);
      }
      writeMeta(userId, "derived", next);
    },
    deleteCloudData: async () => {
      const user = await currentUser();
      if (!user) throw new Error("Sign in to clear synced account data.");
      wipingCloudData = true;
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = 0;
      try {
        await syncTail;
        const { error } = await client.rpc("wipe_my_data");
        if (error) throw error;
        await client.auth.signOut({ scope: "local" }).catch(() => {});
      } catch (error) {
        wipingCloudData = false;
        schedulePush();
        throw error;
      } finally {
        wipingCloudData = false;
      }
    },
    deleteAccount: async verifiedAccessToken => {
      if (typeof verifiedAccessToken !== "string" || !verifiedAccessToken.trim()) {
        throw new Error("Verify your account password before deleting this account.");
      }
      wipingCloudData = true;
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = 0;
      try {
        const response = await fetch(`${config.url.replace(/\/+$/, "")}/functions/v1/delete-account`, {
          method: "POST",
          headers: {
            apikey: config.publishableKey,
            Authorization: `Bearer ${verifiedAccessToken.trim()}`,
            "Content-Type": "application/json"
          },
          body: "{}"
        });
        let result = {};
        try { result = await response.json(); } catch { /* Use an HTTP-specific message when the function returns no JSON. */ }
        if (!response.ok) {
          const status = response.status;
          if (status === 404) throw new Error("Permanent account deletion is not deployed in the Supabase project yet.");
          throw new Error(typeof result.error === "string" ? result.error : "Supabase could not permanently delete this account. Try again later.");
        }
        if (result.success !== "Account deleted.") throw new Error("Supabase did not confirm account deletion. Your account was not cleared from this device.");
        await client.auth.signOut({ scope: "local" }).catch(() => {});
      } catch (error) {
        wipingCloudData = false;
        schedulePush();
        throw error;
      } finally {
        wipingCloudData = false;
      }
    },
    setPin: async pin => {
      const { error } = await client.rpc("set_pin", { p_pin: pin });
      if (error && (error.code === "PGRST202" || /function .*set_pin.*not found|could not find the function/i.test(error.message || ""))) return false;
      if (error) throw error;
      return true;
    },
    clearPin: async () => {
      const { error } = await client.rpc("clear_pin");
      if (error && (error.code === "PGRST202" || /function .*clear_pin.*not found|could not find the function/i.test(error.message || ""))) return false;
      if (error) throw error;
      return true;
    },
    verifyPin: async pin => {
      const { data, error } = await client.rpc("verify_pin", { p_pin: pin });
      if (error && (error.code === "PGRST202" || /function .*verify_pin.*not found|could not find the function/i.test(error.message || ""))) return null;
      if (error) throw error;
      return data;
    },
    syncNow: pushSnapshot,
    hasUnsavedChanges: () => Boolean(activeUserId) && pendingTables(activeUserId).length > 0,
    getSaveState: () => saveState
  };

  // Every change is sent to the cloud as soon as the current action finishes.
  const syncedKeys = new Set(Object.values(keys));
  storage.onWrite(key => { if (syncedKeys.has(key) && activeUserId) schedulePush(); });
  window.addEventListener("online", () => schedulePush());
  client.auth.onAuthStateChange((event, session) => {
    window.NETRAOS_LAST_AUTH_EVENT = event;
    if (event === "SIGNED_OUT") endSession();
    window.dispatchEvent(new CustomEvent("netraos-auth-event", { detail: { event, session } }));
  });
})();
