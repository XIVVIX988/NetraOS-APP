const TOKEN_URL = "https://oauth2.googleapis.com/token";
const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const TOKEN_EARLY_REFRESH_MS = 60_000;
let cachedToken;
let tokenExpiresAt = 0;
let pendingToken;

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function encodeJson(value) {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function parseServiceAccount(raw) {
  if (typeof raw !== "string" || raw.length < 100 || raw.length > 32_000) throw new Error("FCM_NOT_CONFIGURED");
  let value;
  try { value = JSON.parse(raw); } catch { throw new Error("FCM_NOT_CONFIGURED"); }
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      typeof value.project_id !== "string" || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(value.project_id) ||
      typeof value.client_email !== "string" || !/^[^\s@]+@[^\s@]+\.iam\.gserviceaccount\.com$/.test(value.client_email) ||
      typeof value.private_key !== "string" || !value.private_key.includes("-----BEGIN PRIVATE KEY-----")) {
    throw new Error("FCM_NOT_CONFIGURED");
  }
  return { projectId: value.project_id, clientEmail: value.client_email, privateKey: value.private_key };
}

async function importPrivateKey(pem) {
  const encoded = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  let binary;
  try { binary = atob(encoded); } catch { throw new Error("FCM_NOT_CONFIGURED"); }
  const der = Uint8Array.from(binary, char => char.charCodeAt(0));
  try {
    return await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  } catch { throw new Error("FCM_NOT_CONFIGURED"); }
}

async function createAssertion(account, nowSeconds = Math.floor(Date.now() / 1000)) {
  const header = encodeJson({ alg: "RS256", typ: "JWT" });
  const claims = encodeJson({
    iss: account.clientEmail,
    scope: FCM_SCOPE,
    aud: TOKEN_URL,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  });
  const unsigned = `${header}.${claims}`;
  const key = await importPrivateKey(account.privateKey);
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  return `${unsigned}.${base64Url(signature)}`;
}

async function accessToken(account, fetchImpl) {
  if (cachedToken && tokenExpiresAt - Date.now() > TOKEN_EARLY_REFRESH_MS) return cachedToken;
  if (pendingToken) return pendingToken;
  pendingToken = (async () => {
    const assertion = await createAssertion(account);
    const response = await fetchImpl(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
      signal: AbortSignal.timeout(10_000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || typeof result?.access_token !== "string" || !Number.isSafeInteger(result?.expires_in)) throw new Error("FCM_AUTH_FAILED");
    cachedToken = result.access_token;
    tokenExpiresAt = Date.now() + Math.max(60, result.expires_in) * 1000;
    return cachedToken;
  })().finally(() => { pendingToken = undefined; });
  return pendingToken;
}

const APP_URL = "https://xivvix988.github.io/NetraOS-APP/";

// Throws when the server secrets are missing or do not match, before any
// notification is claimed for sending.
export function requireFcmConfig(serviceAccountJson, expectedProjectId) {
  const account = parseServiceAccount(serviceAccountJson);
  if (typeof expectedProjectId !== "string" || account.projectId !== expectedProjectId) throw new Error("FCM_NOT_CONFIGURED");
  return account;
}

// What to do about a failed send: "unregistered" devices are gone for good,
// "retry" may work later, "failed" never will.
async function classifyFailure(response) {
  const body = await response.json().catch(() => null);
  const details = Array.isArray(body?.error?.details) ? body.error.details : [];
  const reason = String(details.find(item => typeof item?.errorCode === "string")?.errorCode || body?.error?.status || response.status).slice(0, 64);
  if (reason === "UNREGISTERED") return { outcome: "unregistered", code: reason };
  if (response.status === 401) { cachedToken = undefined; return { outcome: "retry", code: reason }; }
  if (response.status === 429 || response.status >= 500 || (response.status === 403 && reason !== "SENDER_ID_MISMATCH")) return { outcome: "retry", code: reason };
  return { outcome: "failed", code: reason };
}

// Sends one message and reports the outcome instead of throwing.
export async function sendFcmToFid({ account, fid, title, body, page = "", tag = "", ttlSeconds, fetchImpl = fetch }) {
  if (typeof fid !== "string" || !fid.trim() || fid.length > 128) return { outcome: "failed", code: "INVALID_TARGET" };
  try {
    const token = await accessToken(account, fetchImpl);
    const response = await fetchImpl(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.projectId)}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          fid,
          notification: { title, body },
          ...(page ? { data: { page, tag } } : {}),
          webpush: {
            ...(ttlSeconds ? { headers: { TTL: String(ttlSeconds) } } : {}),
            // The same tag replaces an earlier copy if a send has to be repeated.
            notification: { icon: `${APP_URL}assets/netraos-app-icon.svg`, ...(tag ? { tag } : {}) },
            fcm_options: { link: page ? `${APP_URL}#${page}` : APP_URL },
          },
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) { await response.body?.cancel(); return { outcome: "sent", code: "" }; }
    return await classifyFailure(response);
  } catch (error) {
    const code = error instanceof Error && /^FCM_[A-Z_]+$/.test(error.message) ? error.message : "NETWORK_ERROR";
    return { outcome: code === "FCM_NOT_CONFIGURED" ? "failed" : "retry", code };
  }
}

export async function sendFcmTestToFid({ serviceAccountJson, expectedProjectId, fid, fetchImpl = fetch }) {
  if (typeof fid !== "string" || !fid.trim() || fid.length > 128) throw new Error("INVALID_TARGET");
  const account = requireFcmConfig(serviceAccountJson, expectedProjectId);
  const result = await sendFcmToFid({ account, fid, title: "NetraOS test notification", body: "Push notifications are working on this device.", fetchImpl });
  if (result.outcome === "unregistered") throw new Error("FCM_UNREGISTERED");
  if (result.code === "FCM_NOT_CONFIGURED") throw new Error("FCM_NOT_CONFIGURED");
  if (result.outcome !== "sent") throw new Error("FCM_SEND_FAILED");
  return true;
}
