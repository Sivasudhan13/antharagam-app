/**
 * pushNotification.service.js
 * Firebase Admin v14 compatible — uses getMessaging() from firebase-admin/messaging
 */

const { initializeApp, getApps, cert } = require('firebase-admin/app');
const { getMessaging }                  = require('firebase-admin/messaging');

let initialised = false;

function ensureInit() {
  if (initialised) return true;
  const apps = getApps();
  if (apps.length > 0) {
    // Already initialised (e.g. by googleAuth.service) — reuse
    initialised = true;
    return true;
  }
  const path  = require('path');
  const fs    = require('fs');
  const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  const keyJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!keyPath && !keyJson) return false;
  if (keyPath) {
    const resolved = path.resolve(keyPath);
    if (!fs.existsSync(resolved)) {
      console.warn('[pushService] Service account file not found:', resolved);
      return false;
    }
  }
  try {
    const credential = keyJson
      ? cert(JSON.parse(keyJson))
      : cert(require(path.resolve(keyPath)));
    initializeApp({ credential });
    initialised = true;
    console.log('[pushService] Firebase Admin initialised OK');
    return true;
  } catch (e) {
    console.warn('[pushService] Firebase Admin init error:', e.message);
    return false;
  }
}

/**
 * Send a push notification to a device FCM token.
 */
async function sendPushNotification(fcmToken, { title, body, data = {} }) {
  if (!fcmToken) return false;
  const ok = ensureInit();
  if (!ok) {
    console.warn('[pushService] Firebase Admin not initialised — set FIREBASE_SERVICE_ACCOUNT_PATH in .env');
    return false;
  }
  try {
    const message = {
      token: fcmToken,
      notification: { title, body },
      data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
      android: {
        priority: 'high',
        notification: { channelId: 'calls', priority: 'high', sound: 'default' },
      },
      apns: { payload: { aps: { sound: 'default', badge: 1 } } },
    };
    const result = await getMessaging().send(message);
    console.log('[pushService] FCM sent OK:', result);
    return true;
  } catch (e) {
    console.warn('[pushService] FCM send failed:', e.message, '| token prefix:', fcmToken.slice(0, 20));
    return false;
  }
}

/**
 * Notify a user — saves in-app notification AND sends FCM push.
 */
async function notifyUser(userOrId, { type, title, body, data = {} }) {
  let user = userOrId;
  if (typeof userOrId === 'string' || userOrId instanceof (require('mongoose').Types.ObjectId)) {
    const User = require('../models/User');
    user = await User.findById(userOrId);
  }
  if (!user) return;
  try { await user.pushNotification({ type, title, body, data }); } catch {}
  if (user.fcmToken) {
    await sendPushNotification(user.fcmToken, { title, body, data });
  }
}

module.exports = { sendPushNotification, notifyUser };
