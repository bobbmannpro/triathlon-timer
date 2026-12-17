// 2026-12-16 In-app subscriptions for Swim Meet Studio ("swim") and Timeathon ("tri").
// The phone apps sell the same plans as the website ($15 a month, $100 a year) through
// Google Play and the App Store. These functions check each purchase with the store and
// write hostAccess/{uid}.store.{app} = { until, platform, plan, productId }, next to the
// Stripe record (hostAccess/{uid}.stripe.{app}) that the website billing functions write.
// Its own codebase ("store-billing"), so deploying it never touches the Stripe functions.
//
//   storeVerify  (callable)  the page calls it after a purchase or a Restore.
//   playNotify   (Pub/Sub)   Google Play's real-time notifications: renewals, cancels, refunds.
//   appleNotify  (https)     App Store Server Notifications v2: renewals, expiries, refunds.

const crypto = require("crypto");
const { onCall, onRequest, HttpsError } = require("firebase-functions/v2/https");
const { onMessagePublished } = require("firebase-functions/v2/pubsub");
const { defineString } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");
const { androidpublisher, auth: gauth } = require("@googleapis/androidpublisher");
const { SignedDataVerifier, Environment } = require("@apple/app-store-server-library");

admin.initializeApp();
const db = () => admin.database();

// Not secret: the numeric Apple ID of each app (App Store Connect › App Information).
const APPLE_ID_SWIM = defineString("APPLE_APP_ID_SWIM", { default: "" });
const APPLE_ID_TRI = defineString("APPLE_APP_ID_TRI", { default: "" });
// Pub/Sub topic that Play Console sends real-time notifications to (both apps can share it).
const PLAY_TOPIC = "play-billing";

const APPS = {
  swim: { android: "studio.swimmeet.app", ios: "studio.swimmeet.app", appleId: () => APPLE_ID_SWIM.value() },
  tri:  { android: "com.bobbmann.timeathon", ios: "com.bobbmann.timeathon", appleId: () => APPLE_ID_TRI.value() },
};
const PRODUCTS = {
  "swim.host.monthly": { app: "swim", plan: "month" },
  "swim.host.yearly":  { app: "swim", plan: "year" },
  "tri.host.monthly":  { app: "tri",  plan: "month" },
  "tri.host.yearly":   { app: "tri",  plan: "year" },
};
const GRACE_MS = 3 * 86400000;   // same 3-day cushion the Stripe records carry

// The same two keys the page computes (window.crypto.subtle): Play's obfuscatedAccountId is
// sha256(uid) in hex; Apple's appAccountToken is a UUID made from that hash.
const sha256 = s => crypto.createHash("sha256").update(String(s)).digest("hex");
const accountHash = uid => sha256(uid);
function accountUuid(uid) {
  const h = sha256(uid).slice(0, 32).split("");
  h[12] = "4";
  h[16] = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  const s = h.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

// ── Google Play ───────────────────────────────────────────────────────────
let playClient;
function play() {
  if (!playClient) {
    const auth = new gauth.GoogleAuth({ scopes: ["https://www.googleapis.com/auth/androidpublisher"] });
    playClient = androidpublisher({ version: "v3", auth });
  }
  return playClient;
}
async function playLookup(packageName, token) {
  const r = await play().purchases.subscriptionsv2.get({ packageName, token });
  const s = r.data || {};
  const items = s.lineItems || [];
  let until = 0, productId = null;
  for (const li of items) {
    const t = Date.parse(li.expiryTime || "") || 0;
    if (t > until) { until = t; productId = li.productId; }
  }
  const okState = ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD", "SUBSCRIPTION_STATE_CANCELED"].includes(s.subscriptionState);
  return {
    productId, until: okState ? until : 0,
    cancels: s.subscriptionState === "SUBSCRIPTION_STATE_CANCELED",
    account: s.externalAccountIdentifiers && s.externalAccountIdentifiers.obfuscatedExternalAccountId,
    acknowledged: s.acknowledgementState === "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
    linked: s.linkedPurchaseToken || null,
  };
}
async function playAcknowledge(packageName, productId, token) {
  try { await play().purchases.subscriptions.acknowledge({ packageName, subscriptionId: productId, token, requestBody: {} }); }
  catch (e) { logger.warn("Play acknowledge failed", e.message); }
}

// ── App Store ─────────────────────────────────────────────────────────────
let appleRoots;
async function roots() {
  if (!appleRoots) {
    const urls = ["https://www.apple.com/certificateauthority/AppleRootCA-G3.cer", "https://www.apple.com/certificateauthority/AppleRootCA-G2.cer", "https://www.apple.com/appleca/AppleIncRootCertificate.cer"];
    appleRoots = await Promise.all(urls.map(async u => Buffer.from(await (await fetch(u)).arrayBuffer())));
  }
  return appleRoots;
}
async function appleVerify(app, kind, jws) {
  const cfg = APPS[app];
  const id = Number(cfg.appleId()) || undefined;
  let lastErr;
  for (const env of [Environment.PRODUCTION, Environment.SANDBOX]) {
    if (env === Environment.PRODUCTION && !id) continue;   // production needs the app's Apple ID
    try {
      const v = new SignedDataVerifier(await roots(), true, env, cfg.ios, env === Environment.PRODUCTION ? id : undefined);
      return kind === "notification" ? await v.verifyAndDecodeNotification(jws) : await v.verifyAndDecodeTransaction(jws);
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("not verified");
}
const appleUntil = t => (t && !t.revocationDate ? Number(t.expiresDate) || 0 : 0);

// ── hostAccess ────────────────────────────────────────────────────────────
// Writes store.{app} and keeps the top-level "until" that the database rules check
// (liveRaces publish) at the latest of the live subscriptions. Code and owner access is left alone.
async function applyAccess(uid, app, rec) {
  await db().ref("hostAccess/" + uid).transaction(cur => {
    const v = cur || {};
    v.store = v.store || {};
    if (rec) v.store[app] = rec; else delete v.store[app];
    if (!v.via || v.via === "stripe" || v.via === "store") {
      let best = 0;
      for (const src of [v.stripe, v.store]) for (const k in (src || {})) best = Math.max(best, (src[k] && src[k].until) || 0);
      if (!v.via) v.via = "store";
      if (best) v.until = best; else if (v.via === "store") v.until = 0;
    }
    return v;
  });
}
// One purchase belongs to one account: the first account to check it in keeps it.
async function claim(key, uid, app, platform) {
  const ref = db().ref("storeTokens/" + key);
  const r = await ref.transaction(cur => (cur && cur.uid !== uid ? undefined : { uid, app, platform, at: Date.now() }));
  if (!r.committed) throw new HttpsError("already-exists", "This purchase is linked to another account. Sign in with that account.");
}

exports.storeVerify = onCall({ region: "us-central1" }, async req => {
  const uid = req.auth && req.auth.uid;
  if (!uid || (req.auth.token && req.auth.token.firebase && req.auth.token.firebase.sign_in_provider === "anonymous"))
    throw new HttpsError("unauthenticated", "Sign in first.");
  const { platform, productId, token, jws } = req.data || {};
  const prod = PRODUCTS[productId];
  if (!prod) throw new HttpsError("invalid-argument", "Unknown plan.");
  const app = prod.app;

  if (platform === "android") {
    if (typeof token !== "string" || token.length < 10 || token.length > 4096) throw new HttpsError("invalid-argument", "No purchase.");
    const pkg = APPS[app].android;
    const p = await playLookup(pkg, token).catch(e => { logger.error("Play lookup", e.message); throw new HttpsError("unavailable", "Google Play didn't answer. Try again."); });
    // The Play app (Billing Library) sends the account key; the Timeathon web app (Digital Goods) can't, so its token is claimed below.
    if (p.account && p.account !== accountHash(uid)) throw new HttpsError("permission-denied", "This purchase belongs to another account.");
    if (!p.until || p.productId !== productId) throw new HttpsError("failed-precondition", "This subscription isn't active.");
    await claim("g_" + sha256(token), uid, app, "android");
    if (!p.acknowledged) await playAcknowledge(pkg, productId, token);
    const rec = { until: p.until + GRACE_MS, platform: "android", plan: PRODUCTS[p.productId].plan, productId: p.productId, cancels: p.cancels, at: Date.now() };
    await applyAccess(uid, app, rec);
    return { access: true, until: rec.until };
  }

  if (platform === "ios") {
    if (typeof jws !== "string" || jws.length > 20000) throw new HttpsError("invalid-argument", "No purchase.");
    const t = await appleVerify(app, "transaction", jws).catch(e => { logger.warn("Apple verify", e && e.message); throw new HttpsError("permission-denied", "The App Store couldn't confirm this purchase."); });
    if (t.productId !== productId || !PRODUCTS[t.productId] || PRODUCTS[t.productId].app !== app) throw new HttpsError("invalid-argument", "Wrong plan.");
    if (t.appAccountToken && t.appAccountToken.toLowerCase() !== accountUuid(uid)) throw new HttpsError("permission-denied", "This purchase belongs to another account.");
    const until = appleUntil(t);
    if (until < Date.now()) throw new HttpsError("failed-precondition", "This subscription has ended.");
    await claim("a_" + t.originalTransactionId, uid, app, "ios");
    const rec = { until: until + GRACE_MS, platform: "ios", plan: PRODUCTS[t.productId].plan, productId: t.productId, at: Date.now() };
    await applyAccess(uid, app, rec);
    return { access: true, until: rec.until };
  }
  throw new HttpsError("invalid-argument", "Unknown store.");
});

// Google Play real-time developer notifications (Play Console › Monetization setup).
exports.playNotify = onMessagePublished({ topic: PLAY_TOPIC, region: "us-central1" }, async event => {
  const msg = event.data && event.data.message && event.data.message.json;
  const n = msg && msg.subscriptionNotification;
  if (!n || !n.purchaseToken) return;
  const app = Object.keys(APPS).find(a => APPS[a].android === msg.packageName);
  if (!app) return;
  const own = (await db().ref("storeTokens/g_" + sha256(n.purchaseToken)).once("value")).val();
  if (!own) return;   // not checked in yet: storeVerify handles it when the app sends it
  const p = await playLookup(msg.packageName, n.purchaseToken);
  const rec = p.until > 0 && PRODUCTS[p.productId]
    ? { until: p.until + GRACE_MS, platform: "android", plan: PRODUCTS[p.productId].plan, productId: p.productId, cancels: p.cancels, at: Date.now() }
    : null;
  await applyAccess(own.uid, app, rec);
});

// App Store Server Notifications v2 (App Store Connect › App Information › this URL).
exports.appleNotify = onRequest({ region: "us-central1" }, async (req, res) => {
  if (req.method !== "POST" || !req.body || typeof req.body.signedPayload !== "string") { res.status(400).end(); return; }
  try {
    let n = null, app = null;
    for (const a of Object.keys(APPS)) { try { n = await appleVerify(a, "notification", req.body.signedPayload); app = a; break; } catch (_) {} }
    if (!n || !n.data || !n.data.signedTransactionInfo) { res.status(200).end(); return; }
    const t = await appleVerify(app, "transaction", n.data.signedTransactionInfo);
    const own = (await db().ref("storeTokens/a_" + t.originalTransactionId).once("value")).val();
    if (own && PRODUCTS[t.productId]) {
      const until = appleUntil(t);
      await applyAccess(own.uid, app, until > Date.now()
        ? { until: until + GRACE_MS, platform: "ios", plan: PRODUCTS[t.productId].plan, productId: t.productId, at: Date.now() }
        : null);
    }
    res.status(200).end();
  } catch (e) {
    logger.error("appleNotify", e && e.message);
    res.status(500).end();   // Apple retries
  }
});

// 2026-12-17 Admin page: every account that has signed up, for the owners only.
// Anonymous accounts are counted but not listed.
const OWNER_UIDS = ["nfH10ASvHbZkazkXMkEIoo8IbGY2", "yomrf3PDWoRGMsAZJudT7Y4LuYE3"];
exports.adminUsers = onCall({ region: "us-central1" }, async req => {
  if (!req.auth || !OWNER_UIDS.includes(req.auth.uid)) throw new HttpsError("permission-denied", "Owners only.");
  const users = []; let anonymous = 0; let token;
  do {
    const page = await admin.auth().listUsers(1000, token);
    for (const u of page.users) {
      if (!u.providerData.length) { anonymous++; continue; }
      users.push({ uid: u.uid, email: u.email || "", name: u.displayName || "",
        providers: u.providerData.map(p => p.providerId),
        created: Date.parse(u.metadata.creationTime) || null,
        lastSignIn: Date.parse(u.metadata.lastSignInTime) || null,
        disabled: !!u.disabled });
    }
    token = page.pageToken;
  } while (token && users.length < 20000);
  return { users, anonymous };
});

exports._test = { accountHash, accountUuid };
