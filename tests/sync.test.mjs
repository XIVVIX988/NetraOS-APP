// Runs the real storage and sync modules against an in-memory stand-in for Supabase.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const sources = await Promise.all(["app-storage", "supabase-sync"].map(name => readFile(new URL(`../js/${name}.js`, import.meta.url), "utf8")));
const K = {
  profile: "netraos-profile-v1", settings: "netraos-settings-v1", inventory: "netraos-inventory-v1", power: "netraos-powerup-v1",
  quests: "netraos-quests-v1", achievements: "netraos-achievements-v1", currency: "netraos-currency-v1", tax: "netraos-tax-v1",
  audit: "netraos-security-audit-v1", history: "netraos-dashboard-networth-history-v1", notices: "netraos-in-app-notifications-v1",
  dirty: "netraos-sync-dirty-v1", active: "netraos-active-cloud-account-v1", device: "netraos-device-v1"
};
const A = { id: "user-a", email: "a@example.com", user_metadata: { full_name: "Ann" } };
const B = { id: "user-b", email: "b@example.com", user_metadata: { full_name: "Ben" } };
const primaryKeys = { achievements: ["user_id", "badge_id"], currency_rates: ["user_id", "currency_code"], user_profiles: ["user_id"], user_settings: ["user_id"], tax_profile: ["user_id"], consents: ["user_id"] };

// Postgres returns jsonb with its own key order and timestamps with an offset.
function asPostgres(value, key = "") {
  if (Array.isArray(value)) return value.map(item => asPostgres(item));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).reverse().map(([name, item]) => [name, name === "details" || name === "settings" ? reorder(item) : asPostgres(item, name)]));
  return /_at$/.test(key) && typeof value === "string" ? value.replace(/Z$/, "+00:00") : value;
}
function reorder(value) {
  if (Array.isArray(value)) return value.map(reorder);
  return value && typeof value === "object" ? Object.fromEntries(Object.entries(value).reverse().map(([key, item]) => [key, reorder(item)])) : value;
}
const copy = value => JSON.parse(JSON.stringify(value));

class Cloud {
  tables = {}; calls = 0; offline = false; rejects = new Set(); beforeReply = null;
  rows(table) { return this.tables[table] ??= []; }
  live(table, field) { return this.rows(table).filter(row => !row.deleted_at).map(row => `${row.id}:${row[field]}`).sort(); }
  from(table) {
    let operation = "select", payload, range, single = false;
    const filters = [];
    const query = {
      select: () => query, order: () => query,
      eq: (column, value) => { filters.push(row => String(row[column]) === String(value)); return query; },
      is: (column, value) => { filters.push(row => (row[column] ?? null) === value); return query; },
      in: (column, values) => { filters.push(row => values.map(String).includes(String(row[column]))); return query; },
      range: (from, to) => { range = [from, to]; return query; },
      maybeSingle: () => { single = true; return query; },
      upsert: rows => { operation = "upsert"; payload = copy([].concat(rows)); return query; },
      update: values => { operation = "update"; payload = copy(values); return query; },
      then: (resolve, reject) => this.run(table, operation, payload, filters, range, single).then(resolve, reject)
    };
    return query;
  }
  async run(table, operation, payload, filters, range, single) {
    this.calls += 1;
    if (this.offline) return { data: null, error: new Error("TypeError: Failed to fetch") };
    if (operation !== "select" && this.rejects.has(table)) return { error: new Error(`${table} rejected`) };
    const rows = this.rows(table), key = primaryKeys[table] || ["user_id", "id"];
    let reply = { error: null };
    if (operation === "upsert") {
      const ids = payload.map(row => key.map(column => row[column]).join("|"));
      if (new Set(ids).size !== ids.length) return { error: new Error("ON CONFLICT DO UPDATE command cannot affect row a second time") };
      for (const row of payload) {
        const existing = rows.find(candidate => key.every(column => String(candidate[column]) === String(row[column])));
        if (existing) Object.assign(existing, row); else rows.push(row);
      }
    } else {
      let matches = rows.filter(row => filters.every(filter => filter(row)));
      if (operation === "update") matches.forEach(row => Object.assign(row, payload));
      else {
        matches = matches.slice(range?.[0] ?? 0, Math.min((range?.[1] ?? 999) + 1, (range?.[0] ?? 0) + 1000));
        const data = matches.map(row => asPostgres(copy(row)));
        reply = { data: single ? data[0] ?? null : data, error: null };
      }
    }
    if (this.beforeReply) await this.beforeReply(table, operation);
    return reply;
  }
}

function openBrowser(cloud, user, stored = {}, { confirm = true, online = true } = {}) {
  class Storage {
    constructor(data) { Object.defineProperty(this, "data", { value: data }); }
    getItem(key) { return Object.hasOwn(this.data, key) ? this.data[key] : null; }
    setItem(key, value) { this.data[key] = String(value); }
    removeItem(key) { delete this.data[key]; }
    key(index) { return Object.keys(this.data)[index] ?? null; }
    get length() { return Object.keys(this.data).length; }
  }
  const localStorage = new Storage(stored), sessionStorage = new Storage({});
  const prompts = [], events = [], states = [], navigator = { onLine: online };
  let poll, session = user, authChanged;
  const window = {
    localStorage, sessionStorage, addEventListener() {},
    dispatchEvent: event => { events.push(event.type); if (event.detail?.state) states.push(event.detail.state); },
    confirm: message => { prompts.push(message); return confirm; },
    setInterval: callback => { poll = callback; return 1; },
    NETRAOS_SUPABASE_CONFIG: { url: "https://project.supabase.co", publishableKey: "public", authRedirectUrl: "https://example.com/" },
    supabase: { createClient: () => ({
      from: table => cloud.from(table), rpc: async () => ({ error: null }),
      auth: { getSession: async () => ({ data: { session: session ? { user: session } : null } }), onAuthStateChange: callback => { authChanged = callback; }, signOut: async () => { session = null; authChanged("SIGNED_OUT", null); return { error: null }; } }
    }) }
  };
  const context = vm.createContext({
    window, localStorage, sessionStorage, Storage, navigator, URL, crypto,
    location: { origin: "https://example.com", pathname: "/", href: "https://example.com/" },
    console: { warn() {}, error() {}, log() {} },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    setTimeout: () => 1, clearTimeout() {} // Timers never fire; tests push explicitly.
  });
  sources.forEach(source => vm.runInContext(source, context));
  const storage = window.NetraStorage;
  return {
    stored, prompts, events, states, navigator, storage, api: window.NetraSupabase,
    get: key => JSON.parse(storage.getItem(key)),
    set: (key, value) => storage.setItem(key, JSON.stringify(value)),
    push: () => window.NetraSupabase.syncNow(), poll: () => poll()
  };
}
async function signIn(cloud, user, stored, options) {
  const browser = openBrowser(cloud, user, stored, options);
  await browser.api.bootstrap();
  return browser;
}
const asset = (id, amount, extra = {}) => ({ id, type: "asset", name: id, category: "Bank accounts", amount, ...extra });
const quest = (id, current) => ({ id, name: id, current, target: 100 });
const plan = (incomes = [], budgets = [], spending = []) => ({ incomes, budgets, spending });

async function syncedAccount() {
  const cloud = new Cloud(), pc = await signIn(cloud, A);
  pc.set(K.inventory, [asset("bank", 100), asset("cash", 20)]);
  pc.set(K.quests, [quest("house", 10)]);
  pc.set(K.power, plan([{ id: "pay", name: "Pay", amount: 50 }], [{ id: "food", name: "Food", amount: 5 }]));
  pc.set(K.settings, { accentProfile: "leo", paydayAnchorDay: 1 });
  pc.set(K.currency, { active: "KES", rates: { KES: 1 } });
  pc.set(K.tax, { mode: "gross", value: 1000 });
  await pc.push();
  return { cloud, pc };
}

test("every kind of edit reaches the cloud and nothing financial is written to the browser", async () => {
  const { cloud, pc } = await syncedAccount();
  pc.set(K.quests, [quest("house", 60), quest("car", 5)]);
  pc.set(K.inventory, [asset("bank", 0)]);
  pc.set(K.settings, { ...pc.get(K.settings), accentProfile: "pwani", themeMode: "dark", localPinHash: "hash", localPinSalt: "salt" });
  pc.set(K.currency, { active: "USD", rates: { KES: 1, USD: 129 } });
  pc.set(K.tax, { mode: "net", value: 7 });
  pc.set(K.profile, { ...pc.get(K.profile), username: "annie" });
  pc.set(K.history, [{ at: 1, value: 555 }]);
  pc.set(K.notices, [{ id: "n1", title: "KSh 555" }]);
  assert.equal(pc.api.hasUnsavedChanges(), true);
  await pc.push();
  assert.equal(pc.api.hasUnsavedChanges(), false);
  assert.deepEqual(pc.states.slice(-2), ["saving", "saved"]);
  assert.deepEqual(Object.keys(pc.stored), [K.device]);
  assert.deepEqual(JSON.parse(pc.stored[K.device]), { themeMode: "dark", accentProfile: "pwani", owner: A.id, localPinSalt: "salt", localPinHash: "hash" });

  const reloaded = await signIn(cloud, A, pc.stored);
  assert.deepEqual(reloaded.get(K.quests).map(item => item.current), [5, 60].sort((a, b) => b - a));
  assert.deepEqual(reloaded.get(K.inventory).map(item => item.amount), [0]);
  assert.equal(reloaded.get(K.settings).localPinHash, "hash");
  assert.equal(reloaded.get(K.currency).active, "USD");
  assert.deepEqual(reloaded.get(K.tax), { mode: "net", value: 7 });
  assert.equal(reloaded.get(K.profile).username, "annie");
  assert.deepEqual(reloaded.get(K.history), [{ at: 1, value: 555 }]);
  assert.equal(reloaded.get(K.notices)[0].id, "n1");
  assert.equal(JSON.stringify(cloud.rows("user_settings")).includes("localPin"), false);
});

test("a failed save is reported, kept in memory and sent on retry", async () => {
  const { cloud, pc } = await syncedAccount();
  cloud.offline = true;
  pc.set(K.inventory, [asset("bank", 7)]);
  await assert.rejects(pc.push(), /Failed to fetch/);
  assert.equal(pc.api.getSaveState(), "unreachable");
  assert.equal(pc.api.hasUnsavedChanges(), true);
  cloud.offline = false;
  await pc.push();
  assert.equal(pc.api.getSaveState(), "saved");
  assert.deepEqual(cloud.live("entries", "amount"), ["bank:7"]);
});

test("signing in without a connection fails instead of opening an empty account", async () => {
  const { cloud, pc } = await syncedAccount();
  cloud.offline = true;
  await assert.rejects(signIn(cloud, A, pc.stored, { online: false }), /Failed to fetch/);
});

test("signing out clears the account, and the next person sees none of it", async () => {
  const { cloud, pc } = await syncedAccount();
  pc.set(K.settings, { ...pc.get(K.settings), localPinHash: "ann-pin", localPinSalt: "salt" });
  await pc.push();
  await pc.api.signOut();
  assert.equal(pc.get(K.inventory), null);
  assert.ok(pc.events.includes("netraos-session-ended"));
  const other = await signIn(cloud, B, pc.stored);
  assert.deepEqual(other.get(K.inventory), []);
  assert.equal(other.get(K.settings).localPinHash || "", "");
  assert.deepEqual(cloud.live("entries", "amount"), ["bank:100", "cash:20"]);
});

test("a stale device uploads only what it changed", async () => {
  const { cloud, pc } = await syncedAccount();
  const phone = await signIn(cloud, A);
  phone.set(K.inventory, [asset("bank", 500)]); // also deletes "cash"
  await phone.push();
  pc.set(K.quests, [quest("house", 11)]);
  await pc.push();
  assert.deepEqual(cloud.live("entries", "amount"), ["bank:500"]);
  pc.set(K.inventory, [asset("bank", 100), asset("cash", 20), asset("gold", 1)]);
  await pc.push();
  assert.deepEqual(cloud.live("entries", "amount"), ["bank:500", "gold:1"]);
  assert.deepEqual(pc.get(K.inventory).map(item => `${item.id}:${item.amount}`).sort(), ["bank:500", "gold:1"]);
  assert.ok(pc.events.includes("netraos-cloud-refresh"));
});

test("a record edited on two devices keeps the edit being saved, and a deletion is not undone", async () => {
  const { cloud, pc } = await syncedAccount();
  const phone = await signIn(cloud, A);
  phone.set(K.inventory, [asset("bank", 500), asset("cash", 20)]);
  await phone.push();
  pc.set(K.inventory, [asset("bank", 300)]);
  await pc.push();
  assert.deepEqual(cloud.live("entries", "amount"), ["bank:300"]);
  await phone.poll();
  assert.deepEqual(phone.get(K.inventory).map(item => item.amount), [300]);
});

test("settings changed on two devices are merged field by field", async () => {
  const { cloud, pc } = await syncedAccount();
  const phone = await signIn(cloud, A);
  phone.set(K.settings, { ...phone.get(K.settings), paydayAnchorDay: 25 });
  await phone.push();
  pc.set(K.settings, { accentProfile: "kitenge", paydayAnchorDay: 1, localPinHash: "device-only", localPinSalt: "salt" });
  await pc.push();
  assert.deepEqual(cloud.rows("user_settings")[0].settings, { accentProfile: "kitenge", paydayAnchorDay: 25 });
  assert.equal(pc.get(K.settings).paydayAnchorDay, 25);
  assert.equal(pc.get(K.settings).localPinHash, "device-only");
});

test("automatic interest never overwrites a balance edited on another device", async () => {
  const { cloud, pc } = await syncedAccount();
  const phone = await signIn(cloud, A);
  phone.set(K.inventory, [asset("bank", 500), asset("cash", 20)]);
  await phone.push();
  const before = pc.get(K.inventory), after = before.map(item => ({ ...item, amount: item.amount + 1 }));
  pc.api.noteAutomaticGrowth(before, after);
  pc.set(K.inventory, after);
  await pc.push();
  assert.deepEqual(cloud.live("entries", "amount"), ["bank:500", "cash:21"]);
});

// What the previous, browser-saving release left on disk.
function legacyDisk({ dirty = [], baselines = { entries: ["bank", "cash"], goals: ["house"] }, ...data } = {}) {
  const values = {
    [K.profile]: { id: A.id, name: "Ann", email: A.email }, [K.active]: null,
    [K.inventory]: [asset("bank", 100), asset("cash", 20)], [K.quests]: [quest("house", 10)], ...data
  };
  const stored = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null).map(([key, value]) => [key, JSON.stringify(value)]));
  stored[K.active] = A.id;
  stored[K.dirty] = JSON.stringify(Object.fromEntries(dirty.map(key => [key, "marker"])));
  for (const [table, ids] of Object.entries(baselines)) stored[`netraos-sync-baseline-v1-${A.id}-${table}`] = JSON.stringify(ids);
  return stored;
}
const leftovers = stored => Object.keys(stored).filter(key => key !== K.device);

test("records saved by the previous release are merged, uploaded, then removed from the browser", async () => {
  const { cloud } = await syncedAccount();
  cloud.rows("entries").find(row => row.id === "bank").details.amount = 250;
  const browser = await signIn(cloud, A, legacyDisk({ dirty: [K.quests], [K.quests]: [quest("house", 33), quest("unsent", 3)] }));
  assert.equal(browser.prompts.length, 0);
  assert.deepEqual(browser.get(K.inventory).map(item => item.amount), [250, 20]);
  assert.deepEqual(cloud.live("goals", "current_amount"), ["house:33", "unsent:3"]);
  assert.deepEqual(leftovers(browser.stored), []);
});

test("the old browser copy is kept until the cloud has confirmed every record", async () => {
  const cloud = new Cloud();
  cloud.rejects.add("entries");
  const stored = legacyDisk({ baselines: {} });
  const browser = await signIn(cloud, A, stored);
  assert.equal(browser.prompts.length, 1);
  assert.ok(stored[K.inventory].includes("bank"));
  cloud.rejects.clear();
  await browser.poll();
  assert.deepEqual(cloud.live("entries", "amount"), ["bank:100", "cash:20"]);
  assert.deepEqual(leftovers(stored), []);
});

test("a copy from a replaced project is recognised by email and uploaded in full", async () => {
  const cloud = new Cloud(), replacement = { ...A, id: "new-project-user" };
  const browser = await signIn(cloud, replacement, legacyDisk());
  assert.deepEqual(cloud.live("entries", "amount"), ["bank:100", "cash:20"]);
  assert.deepEqual(leftovers(browser.stored), []);
});

test("cancelling the upload leaves the old copy alone and shows only cloud data", async () => {
  const cloud = new Cloud(), stored = legacyDisk();
  const browser = await signIn(cloud, A, stored, { confirm: false });
  assert.deepEqual(browser.get(K.inventory), []);
  browser.set(K.currency, { active: "USD", rates: { KES: 1, USD: 129 } });
  await browser.push();
  assert.deepEqual(cloud.live("entries", "amount"), []);
  assert.ok(stored[K.inventory].includes("bank"));
  await browser.api.bootstrap();
  assert.equal(browser.prompts.length, 1, "a reload in the same tab does not ask again");
  const again = await signIn(cloud, A, stored);
  assert.equal(again.prompts.length, 1);
  assert.deepEqual(cloud.live("entries", "amount"), ["bank:100", "cash:20"]);
  assert.deepEqual(cloud.live("goals", "current_amount"), ["house:10"]);
  assert.deepEqual(leftovers(stored), []);
});

test("another person's old browser copy is never shown, uploaded or deleted", async () => {
  const cloud = new Cloud(), stored = legacyDisk();
  const browser = await signIn(cloud, B, stored);
  assert.equal(browser.prompts.length, 0);
  assert.deepEqual(browser.get(K.inventory), []);
  assert.ok(stored[K.inventory].includes("bank"));
  assert.equal(cloud.rows("entries").length, 0);
});

test("records set aside for this account by the previous release are recovered", async () => {
  const { cloud } = await syncedAccount();
  const stored = { "netraos-migration-backup-user-a": JSON.stringify({ [K.profile]: { email: A.email }, [K.inventory]: [asset("bank", 1), asset("aside", 9)], [K.quests]: null }), [`netraos-sync-baseline-v1-${A.id}-entries`]: JSON.stringify(["bank", "cash"]), [K.profile]: JSON.stringify({ email: B.email }), [K.active]: B.id };
  await signIn(cloud, A, stored);
  assert.ok(cloud.live("entries", "amount").includes("aside:9"));
  assert.ok(cloud.live("entries", "amount").includes("bank:100"));
  assert.deepEqual(leftovers(stored).sort(), [K.active, K.profile].sort());
  assert.deepEqual(cloud.live("goals", "current_amount"), ["house:10"]);
});

test("the starter quest never replaces real quests", async () => {
  const { cloud } = await syncedAccount();
  const browser = openBrowser(cloud, A);
  browser.set(K.quests, [{ id: "emergency-fund", name: "Emergency fund", current: 0, target: 0 }]);
  await browser.api.bootstrap();
  assert.deepEqual(browser.get(K.quests).map(item => item.id), ["house"]);
  assert.deepEqual(cloud.live("goals", "current_amount"), ["house:10"]);
});

test("an edit made while a save is in flight is kept and sent next", async () => {
  const { cloud, pc } = await syncedAccount();
  pc.set(K.quests, [quest("house", 20)]);
  cloud.beforeReply = (table, operation) => {
    if (table !== "goals" || operation !== "upsert") return;
    cloud.beforeReply = null;
    pc.set(K.quests, [quest("house", 30)]);
  };
  await pc.push();
  assert.deepEqual(pc.get(K.quests).map(item => item.current), [30]);
  assert.equal(pc.api.hasUnsavedChanges(), true);
  await pc.push();
  assert.deepEqual(cloud.live("goals", "current_amount"), ["house:30"]);
});

test("one rejected table does not block the others and is retried", async () => {
  const { cloud, pc } = await syncedAccount();
  cloud.rejects.add("entries");
  pc.set(K.inventory, [asset("bank", 1)]);
  pc.set(K.quests, [quest("house", 99)]);
  await assert.rejects(pc.push(), /entries rejected/);
  assert.equal(pc.api.getSaveState(), "failed");
  assert.deepEqual(cloud.live("goals", "current_amount"), ["house:99"]);
  cloud.rejects.clear();
  await pc.poll();
  assert.deepEqual(cloud.live("entries", "amount"), ["bank:1"]);
});

test("more than one page of records syncs, and security history is kept", async () => {
  const { cloud, pc } = await syncedAccount();
  pc.set(K.inventory, Array.from({ length: 1500 }, (_, index) => asset(`e${index}`, index)));
  pc.set(K.audit, [{ action: "Two", at: "2026-12-02T00:00:00.000Z" }, { action: "One", at: "2026-12-01T00:00:00.000Z" }]);
  await pc.push();
  const phone = await signIn(cloud, A);
  assert.equal(phone.get(K.inventory).length, 1500);
  assert.deepEqual(phone.get(K.audit).map(item => item.action), ["Two", "One"]);
  await phone.push();
  assert.equal(cloud.rows("audit_log").length, 2);
});

test("an edit sends only its own table, and an unchanged account does not redraw the page", async () => {
  const { cloud, pc } = await syncedAccount();
  cloud.calls = 0;
  pc.set(K.quests, [quest("house", 12)]);
  await pc.push();
  assert.equal(cloud.calls, 2);
  pc.events.length = 0;
  await pc.poll();
  assert.deepEqual(pc.events, []);
});
