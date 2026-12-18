import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { sendFcmTestToFid } from "../supabase/functions/_shared/push-fcm.mjs";

const migration = fs.readFileSync(new URL("../supabase/migrations/20261209000200_push_test_delivery.sql", import.meta.url), "utf8");
const handler = fs.readFileSync(new URL("../supabase/functions/_shared/push-stage3a.ts", import.meta.url), "utf8");
const page = fs.readFileSync(new URL("../js/register-service-worker.js", import.meta.url), "utf8");
const worker = fs.readFileSync(new URL("../service-worker.js", import.meta.url), "utf8");

test("test-send database RPC only returns an active consented device FID to service_role", () => {
  assert.match(migration, /device_row\.status <> 'active' or not device_row\.app_consent or device_row\.fid is null/i);
  assert.match(migration, /interval '1 minute'/i);
  assert.match(migration, /revoke all on function public\.push_claim_test_send\(uuid, uuid\) from public, anon, authenticated, service_role/i);
  assert.match(migration, /grant execute on function public\.push_claim_test_send\(uuid, uuid\) to service_role/i);
  assert.match(handler, /push_claim_test_send/);
  assert.match(handler, /body\.value\.client_instance_id/);
  assert.doesNotMatch(handler.slice(handler.indexOf("export async function handlePushTestSend"), handler.indexOf("function constantTimeEqual")), /body\.value\.fid|body\.value\.title|body\.value\.text/);
});

test("browser test-send path targets only this active, consented browser", () => {
  assert.match(page, /state\.state !== "active" \|\| state\.app_consent !== true/);
  assert.match(page, /edgeRequest\("push-send-test", \{ client_instance_id: instanceId \}, userId\)/);
  assert.match(worker, /firebase\.messaging\(\)/);
  assert.match(worker, /firebase-messaging-compat\.js/);
});

test("FCM helper signs a service-account assertion and sends a fixed FID-targeted message", async () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" });
  const serviceAccountJson = JSON.stringify({
    project_id: "netraos-test-project",
    client_email: "netraos-test@netraos-test-project.iam.gserviceaccount.com",
    private_key: privateKeyPem,
  });
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({ url, init });
    if (url === "https://oauth2.googleapis.com/token") return new Response(JSON.stringify({ access_token: "test-access-token", expires_in: 3600 }), { status: 200 });
    return new Response(JSON.stringify({ name: "projects/netraos-test-project/messages/test" }), { status: 200 });
  };

  assert.equal(await sendFcmTestToFid({ serviceAccountJson, expectedProjectId: "netraos-test-project", fid: "test-firebase-installation-id", fetchImpl }), true);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, "https://oauth2.googleapis.com/token");
  assert.equal(requests[1].url, "https://fcm.googleapis.com/v1/projects/netraos-test-project/messages:send");
  const form = new URLSearchParams(String(requests[0].init.body));
  const assertion = form.get("assertion");
  const [header, claims, signature] = assertion.split(".");
  const unsigned = `${header}.${claims}`;
  assert.equal(verify("RSA-SHA256", Buffer.from(unsigned), createPublicKey(privateKey), Buffer.from(signature.replace(/-/g, "+").replace(/_/g, "/"), "base64")), true);
  assert.equal(JSON.parse(Buffer.from(claims, "base64url").toString("utf8")).scope, "https://www.googleapis.com/auth/firebase.messaging");
  const payload = JSON.parse(requests[1].init.body);
  assert.equal(payload.message.fid, "test-firebase-installation-id");
  assert.deepEqual(payload.message.notification, {
    title: "NetraOS test notification",
    body: "Push notifications are working on this device.",
  });
  assert.equal(payload.message.webpush.fcm_options.link, "https://xivvix988.github.io/NetraOS-APP/");
  assert.doesNotMatch(String(requests[0].init.body), /private_key/);
});

test("FCM helper rejects malformed targets before attempting authentication", async () => {
  await assert.rejects(
    sendFcmTestToFid({ serviceAccountJson: "", expectedProjectId: "", fid: "", fetchImpl: async () => { throw new Error("must not fetch"); } }),
    /INVALID_TARGET/,
  );
});
