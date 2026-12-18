// Real notifications: the Firebase sender, the dispatcher, notification clicks,
// and the database rules compared with the app's own calculations.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { requireFcmConfig, sendFcmToFid } from "../supabase/functions/_shared/push-fcm.mjs";
import { handlePushDispatch } from "../supabase/functions/_shared/push-stage3a.ts";
import { runValidatedPsql, validatePushTestDatabaseUrl } from "./push-stage3a-db-connection.mjs";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const databaseUrl = process.env.NETRAOS_PUSH_TEST_DATABASE_URL, disposable = process.env.NETRAOS_PUSH_TEST_DISPOSABLE;
const skip = validatePushTestDatabaseUrl(databaseUrl, disposable).ok && spawnSync("psql", ["--version"], { stdio: "ignore" }).status === 0
  ? false : "Needs the disposable local netraos_push_test database.";
const psql = sql => runValidatedPsql(databaseUrl, disposable, sql);
const literal = value => `'${String(value).replace(/'/g, "''")}'`;

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const serviceAccountJson = JSON.stringify({
  project_id: "netraos-test-project", client_email: "t@netraos-test-project.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" })
});
const account = requireFcmConfig(serviceAccountJson, "netraos-test-project");
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const googleToken = () => json({ access_token: "token", expires_in: 3600 });
const fcmError = (status, errorCode, name = "X") => json({ error: { status: name, details: errorCode ? [{ "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode }] : [] } }, status);

test("a message carries its page, tag and lifetime", async () => {
  let sent;
  const result = await sendFcmToFid({ account, fid: "fid", title: "Title", body: "Body", page: "quests", tag: "goal:1", ttlSeconds: 90, fetchImpl: async (url, init) => {
    if (url.includes("oauth2")) return googleToken();
    sent = JSON.parse(init.body).message;
    return json({});
  } });
  assert.deepEqual(result, { outcome: "sent", code: "" });
  assert.deepEqual(sent.data, { page: "quests", tag: "goal:1" });
  assert.equal(sent.webpush.headers.TTL, "90");
  assert.equal(sent.webpush.notification.tag, "goal:1");
  assert.equal(sent.webpush.fcm_options.link, "https://xivvix988.github.io/NetraOS-APP/#quests");
});

test("Firebase errors decide between retrying, giving up and releasing the device", async () => {
  const cases = [
    [() => fcmError(404, "UNREGISTERED"), "unregistered"], [() => fcmError(400, "INVALID_ARGUMENT"), "failed"],
    [() => fcmError(403, "SENDER_ID_MISMATCH"), "failed"], [() => fcmError(429, "QUOTA_EXCEEDED"), "retry"],
    [() => fcmError(503, "UNAVAILABLE"), "retry"], [() => fcmError(403, "", "PERMISSION_DENIED"), "retry"],
    [() => new Response("not json", { status: 502 }), "retry"], [() => { throw new TypeError("network"); }, "retry"], [() => fcmError(401, ""), "retry"]
  ];
  for (const [respond, outcome] of cases) {
    const result = await sendFcmToFid({ account, fid: "fid", title: "T", body: "B", fetchImpl: async url => url.includes("oauth2") ? googleToken() : respond() });
    assert.equal(result.outcome, outcome, JSON.stringify(result));
  }
});

// ---- Dispatcher -----------------------------------------------------------
const jobSecret = "s".repeat(40);
const environment = {
  SUPABASE_URL: "http://supabase.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: process.env.NETRAOS_PUSH_TEST_SERVICE_JWT || "service",
  FIREBASE_APP_ID: "netra-test-app", FIREBASE_PROJECT_ID: "netraos-test-project", FIREBASE_SERVICE_ACCOUNT_JSON: serviceAccountJson, PUSH_DISPATCH_JOB_SECRET: jobSecret
};
const dispatchRequest = (headers = {}, method = "POST") => new Request("http://edge.test/push-dispatch", { method, headers: { Authorization: `Bearer ${jobSecret}`, ...headers } });
async function dispatch({ request = dispatchRequest(), env = {}, rpc, firebase = () => json({}) }) {
  const originalFetch = globalThis.fetch, fcm = [];
  globalThis.Deno = { env: { get: name => ({ ...environment, ...env })[name] } };
  globalThis.fetch = async (url, init) => {
    url = String(url);
    if (url.startsWith("https://oauth2.googleapis.com/")) return googleToken();
    if (url.startsWith("https://fcm.googleapis.com/")) { const { message } = JSON.parse(init.body); fcm.push(message); return firebase(message); }
    assert.ok(url.startsWith("http://supabase.test/rest/v1/rpc/"), `unexpected request: ${url}`);
    return rpc(url.slice(33), JSON.parse(init.body), init, originalFetch);
  };
  try { const response = await handlePushDispatch(request); return { status: response.status, body: await response.json(), fcm }; }
  finally { globalThis.fetch = originalFetch; delete globalThis.Deno; }
}
const configured = { firebase_app_id: "netra-test-app", enabled: true, current_fingerprint_version: "v1", accepted_fingerprint_versions: ["v1"] };

test("the dispatcher refuses browsers, wrong secrets and incomplete setup before touching the outbox", async () => {
  const calls = [], rpc = async name => { calls.push(name); return json([configured]); };
  const status = async options => (await dispatch({ rpc, ...options })).status;
  assert.equal(await status({ request: dispatchRequest({ Origin: "https://xivvix988.github.io" }) }), 403);
  assert.equal(await status({ request: dispatchRequest({}, "GET") }), 405);
  assert.equal(await status({ request: dispatchRequest({ Authorization: "Bearer wrong" }) }), 401);
  assert.equal(await status({ env: { PUSH_DISPATCH_JOB_SECRET: undefined }, request: dispatchRequest({ Authorization: "Bearer " }) }), 401);
  assert.equal(await status({ env: { FIREBASE_SERVICE_ACCOUNT_JSON: undefined } }), 503);
  assert.equal(await status({ env: { FIREBASE_PROJECT_ID: "another-project" } }), 503);
  assert.ok(calls.every(name => name === "read_push_runtime_config"), calls.join());
});

test("the dispatcher sends every batch, and still sends when preparing reminders fails", async () => {
  let remaining = 120, completed = 0;
  const result = await dispatch({ rpc: async (name, args) => {
    if (name === "read_push_runtime_config") return json([configured]);
    if (name === "push_prepare_notifications") return json({}, 500);
    if (name === "push_complete_delivery") { assert.equal(args.p_outcome, "sent"); completed += 1; return json(true); }
    const size = Math.min(args.p_limit, remaining); remaining -= size;
    return json(Array.from({ length: size }, (_, id) => ({ delivery_id: id, claim_token: randomUUID(), fid: `f${id}`, title: "T", body: "B", page: "quests", tag: "t", ttl_seconds: 60 })));
  } });
  assert.deepEqual([result.status, result.body.sent, completed], [200, 120, 120]);
});

test("the dispatcher stops claiming when Firebase cannot be reached", async () => {
  let claims = 0;
  const result = await dispatch({ firebase: () => { throw new TypeError("down"); }, rpc: async name => {
    if (name === "read_push_runtime_config") return json([configured]);
    if (name !== "push_claim_deliveries") return json(0);
    claims += 1;
    return json(Array.from({ length: 50 }, (_, id) => ({ delivery_id: id, claim_token: randomUUID(), fid: "f", title: "T", body: "B", page: "", tag: "", ttl_seconds: 60 })));
  } });
  assert.deepEqual([claims, result.body.retry], [1, 50]);
});

test("a password change reaches Firebase, and a dead device is released", { skip }, async () => {
  const user = randomUUID(), [live, dead] = [randomUUID(), randomUUID()];
  // With a REST URL this uses the real Supabase API layer; otherwise psql as service_role.
  const rest = process.env.NETRAOS_PUSH_TEST_REST_URL;
  const rpc = async (name, args, init, realFetch) => {
    if (rest) return realFetch(`${rest}/rpc/${name}`, init);
    const list = Object.entries(args).map(([key, value]) => `${key} => ${value === null ? "null" : literal(value)}`).join(", ");
    const setRows = ["read_push_runtime_config", "push_claim_deliveries"].includes(name);
    const out = await psql(`set role service_role; select set_config('request.jwt.claim.role','service_role',false) \\g /dev/null\nselect ${setRows ? "coalesce(json_agg(r), '[]')" : "to_json(r)"} from public.${name}(${list}) r;`);
    return new Response(out, { status: 200 });
  };
  await psql(`insert into auth.users(id, aud, role, email, encrypted_password) values ('${user}','authenticated','authenticated','${user}@example.invalid','old');
    select netra_private.provision_push_firebase_app('netra-test-app', false); select netra_private.provision_push_firebase_app('netra-test-app', true);
    insert into netra_private.push_devices(user_id, client_instance_id, status, app_consent, consent_version, consented_at, fid, last_registered_at)
      values ('${user}','${live}','active',true,'v1',now(),'live-${live}',now()), ('${user}','${dead}','active',true,'v1',now(),'dead-${dead}',now());
    update auth.users set encrypted_password = 'new' where id = '${user}';`);
  try {
    const result = await dispatch({ rpc, firebase: message => message.fid.startsWith("dead") ? fcmError(404, "UNREGISTERED") : json({}) });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const mine = result.fcm.filter(message => [`live-${live}`, `dead-${dead}`].includes(message.fid));
    assert.equal(mine.length, 2);
    assert.equal(mine[0].notification.title, "Your password was changed");
    assert.equal(mine[0].data.page, "settings");
    assert.equal(await psql(`select string_agg(status, ',' order by status) from netra_private.push_deliveries where user_id = '${user}'`), "failed,sent");
    assert.equal(await psql(`select status || ':' || (fid is null) from netra_private.push_devices where client_instance_id = '${dead}'`), "pending:true");
    const again = await dispatch({ rpc });
    assert.equal(again.fcm.filter(message => message.fid.includes(live)).length, 0, "nothing is sent twice");
  } finally { await psql(`delete from auth.users where id = '${user}'`); }
});

test("two dispatchers running together never claim the same message", { skip }, async () => {
  const user = randomUUID(), device = randomUUID();
  await psql(`insert into auth.users(id, aud, role, email) values ('${user}','authenticated','authenticated','${user}@example.invalid');
    insert into netra_private.push_devices(user_id, client_instance_id, status, app_consent, consent_version, consented_at, fid, last_registered_at)
      values ('${user}','${device}','active',true,'v1',now(),'race-${device}',now());
    select count(netra_private.push_enqueue('${user}','account_security','T','B','settings','race:'||n, now() + interval '1 hour')) from generate_series(1,60) n;`);
  try {
    const claim = `begin; select delivery_id from public.push_claim_deliveries(40) where user_id = '${user}'; select pg_sleep(0.3) \\g /dev/null\ncommit;`;
    const [a, b] = (await Promise.all([psql(claim), psql(claim)])).map(out => out.split("\n").filter(Boolean));
    assert.equal(new Set([...a, ...b]).size, a.length + b.length);
    assert.equal(a.length + b.length, 60);
  } finally { await psql(`delete from auth.users where id = '${user}'`); }
});

// ---- The database rules must agree with js/scrip.js -----------------------
function appCalculations() {
  const source = read("js/scrip.js");
  const take = name => { const start = source.indexOf(`\nfunction ${name}(`); assert.ok(start > 0, name); return source.slice(start, source.indexOf("\n}\n", start) + 2); };
  const names = ["monthKey", "paydayDate", "getCurrentCycleStartDate", "getReportCycleBounds", "getReportMonth", "spendingForReport", "reportMonthCount",
    "incomeFrequency", "incomeIntervalMonths", "incomeAnchorDate", "incomeExpectedInMonth", "incomeForecastForMonth", "actualIncomeForMonth", "incomeOutlookForMonth", "forecastPaymentDate", "localDateValue"];
  const context = vm.createContext({});
  vm.runInContext(`
    let now, payday; const RealDate = Date;
    Date = class extends RealDate { constructor(...args) { if (args.length) super(...args); else super(now); } };
    const getReportPeriod = () => "This month";
    const getStoredSettings = () => ({ paydayAnchorDay: payday, financialYearStartMonth: 1 });
    ${names.map(take).join("\n")}
    calculate = (today, anchor, incomes, spending) => {
      now = new RealDate(today + "T12:00:00").getTime(); payday = anchor;
      return JSON.stringify({
        start: getReportCycleBounds().start, income: incomeOutlookForMonth(incomes, getReportMonth()),
        spending: spendingForReport(spending).reduce((total, item) => total + item.amount, 0),
        due: incomes.filter(item => incomeExpectedInMonth(item, monthKey()) && forecastPaymentDate(item, monthKey()) === today).length
      });
    };`, context);
  return (...args) => JSON.parse(context.calculate(...args));
}

test("reminder and overspending rules match the app on 400 random accounts", { skip }, async () => {
  const calculate = appCalculations();
  let seed = 20261217;
  const random = max => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor(seed / 4294967296 * max); };
  const pick = list => list[random(list.length)], pad = value => String(value).padStart(2, "0");
  const day = () => { const year = 2026 + random(3), month = 1 + random(12); return `${year}-${pad(month)}-${pad(pick([1, 15, 28, new Date(year, month, 0).getDate(), 1 + random(28)]))}`; };
  const user = randomUUID(), expected = [], statements = [];
  for (let index = 0; index < 400; index += 1) {
    const today = day(), payday = pick([1, 5, 15, 28, 30, 31]), near = () => random(3) ? `${today.slice(0, 8)}${pad(1 + random(28))}` : day();
    const incomes = Array.from({ length: random(5) }, () => {
      const date = random(3) ? (random(2) ? today : near()) : day();
      if (!random(4)) return { status: "received", date, amount: 1 + random(900), recurring: false };
      return { status: "expected", category: pick(["Salary", "Business"]), expectedDate: date, startMonth: date.slice(0, 7), amount: 1 + random(900), recurring: random(4) > 0,
        frequency: pick(["monthly", "quarterly", "semiannual", "yearly", "custom", "once"]), ...(random(2) ? { intervalMonths: pick([0, 1, 2, 5, 99]) } : {}),
        ...(random(3) ? {} : { receivedMonths: [today.slice(0, 7)] }) };
    });
    const spending = Array.from({ length: random(6) }, () => {
      const date = random(4) ? near() : day(), kind = random(5);
      return { amount: 1 + random(900), recurring: pick([true, false, false]), ...(kind === 0 ? { month: date.slice(0, 7) } : kind === 1 ? {} : { date, month: date.slice(0, 7) }) };
    });
    const { due, ...totals } = calculate(today, payday, incomes, spending);
    expected.push({ ...totals, due });
    const rows = (table, items) => items.map((item, id) => `insert into public.${table}(id,user_id,amount,month,details) values ('${id}','${user}',${item.amount},${literal(item.month || item.date?.slice(0, 7) || item.expectedDate?.slice(0, 7) || "")},${literal(JSON.stringify({ id, ...item }))});`).join("\n");
    statements.push(`delete from public.incomes where user_id='${user}'; delete from public.spending where user_id='${user}';
      update public.user_settings set settings='{"paydayAnchorDay":${payday}}' where user_id='${user}';
      ${rows("incomes", incomes)}\n${rows("spending", spending)}
      select json_build_object('start',cycle_start,'income',income,'spending',spending,'due',
        (select count(*) from public.incomes where user_id='${user}' and netra_private.push_income_due(details, month, '${today}', ${payday}) = '${today}')) from netra_private.push_cycle_totals('${user}','${today}');`);
  }
  const output = await psql(`begin; insert into auth.users(id, aud, role, email) values ('${user}','authenticated','authenticated','${user}@example.invalid');
    insert into public.user_settings(user_id) values ('${user}');\n${statements.join("\n")}\nrollback;`);
  const actual = output.split("\n").filter(Boolean).map(line => JSON.parse(line));
  assert.equal(actual.length, expected.length);
  actual.forEach((row, index) => assert.deepEqual(row, expected[index], `account ${index}`));
  assert.ok(expected.some(row => row.due) && expected.some(row => row.income && row.spending > row.income), "the sample exercises both rules");
});

// ---- Browser --------------------------------------------------------------
test("clicking a notification opens its page in an open tab or a new window", async () => {
  async function click(data, clients) {
    const listeners = {}, opened = [], posted = [];
    let work, stopped = false;
    const self = { addEventListener: (name, listener) => { listeners[name] ??= listener; }, registration: { scope: "https://app.test/NetraOS-APP/" }, location: { origin: "https://app.test" },
      clients: { matchAll: async () => clients.map(url => ({ url, focus: async () => {}, postMessage: message => posted.push({ ...message }) })), openWindow: async url => { opened.push(url); } } };
    vm.runInNewContext(read("service-worker.js"), { self, importScripts() { throw new Error("offline"); }, URL, Set, Promise, caches: {} });
    listeners.notificationclick({ notification: { data, close() {} }, stopImmediatePropagation() { stopped = true; }, waitUntil(promise) { work = promise; } });
    await work;
    assert.ok(stopped);
    return { opened, posted };
  }
  const push = page => ({ FCM_MSG: { data: { page } } });
  assert.deepEqual((await click(push("quests"), [])).opened, ["https://app.test/NetraOS-APP/#quests"]);
  assert.deepEqual((await click(push("https://evil.test"), [])).opened, ["https://app.test/NetraOS-APP/#dashboard"]);
  assert.deepEqual((await click({ netraPage: "inventory" }, ["https://app.test/other/"])).opened.length, 1);
  assert.deepEqual(await click({ netraPage: "power-up" }, ["https://app.test/NetraOS-APP/#stats"]), { opened: [], posted: [{ type: "netraos-open-page", page: "power-up" }] });
});

test("Pause pauses, and the two copies of the reset function match", () => {
  const client = read("js/register-service-worker.js"), page = read("js/scrip.js");
  assert.match(page, /data-push-pause>Pause this device/);
  assert.match(client, /closest\("\[data-push-pause\]"\)/);
  assert.match(client, /async function pauseCurrentDevice\(\)[\s\S]{0,700}pauseRegisteredDevice\(instanceId/);
  const wipe = sql => sql.slice(sql.indexOf("create or replace function public.wipe_my_data()")).split("$$;")[0];
  assert.equal(wipe(read("supabase/schema.sql")), wipe(read("supabase/migrations/20261217000100_push_delivery.sql")));
});
