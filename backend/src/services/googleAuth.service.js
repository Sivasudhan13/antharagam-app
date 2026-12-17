/**
 * googleAuth.service.js
 *
 * Verifies a Firebase ID token using either:
 *   A) Firebase Admin SDK  — if service account is configured (preferred for production)
 *   B) Firebase REST API   — fallback, no service account needed (works in dev)
 *
 * To use Admin SDK (option A):
 *   1. Firebase Console → Project Settings → Service Accounts → Generate new private key
 *   2. Save as backend/firebase-service-account.json
 *   3. Set FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json in .env
 */

const admin  = require('firebase-admin');
const { initializeApp, getApps, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const https  = require('https');
const path   = require('path');
const fs     = require('fs');

let adminInitialised = false;

function tryInitFirebaseAdmin() {
  if (adminInitialised) return true;
  const apps = getApps();
  if (apps.length > 0) { adminInitialised = true; return true; }

  const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  const keyJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (!keyPath && !keyJson) return false;

  if (keyPath) {
    const resolved = path.resolve(keyPath);
    if (!fs.existsSync(resolved)) {
      console.warn(`[googleAuthService] Service account file not found: ${resolved}`);
      return false;
    }
  }

  try {
    const credential = keyJson
      ? cert(JSON.parse(keyJson))
      : cert(require(path.resolve(keyPath)));

    initializeApp({ credential });
    adminInitialised = true;
    return true;
  } catch (e) {
    console.warn('[googleAuthService] Failed to init Firebase Admin:', e.message);
    return false;
  }
}

/**
 * Fallback: verify Firebase ID token via Google's public REST endpoint.
 * No service account needed — Google validates the JWT signature itself.
 * @param {string} idToken
 * @returns {Promise<{ uid, email, name, picture }>}
 */
function verifyViaRestApi(idToken) {
  const projectId = process.env.FIREBASE_PROJECT_ID || 'anthapuram-51a4f';
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${process.env.FIREBASE_API_KEY || 'AIzaSyCEvWZuzfuNGjxxo1OZRJUAGyrd-W6oBr4'}`;

  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ idToken });
    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    };

    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.error) {
            return reject(new Error(parsed.error.message || 'Invalid Firebase token'));
          }
          const user = parsed.users?.[0];
          if (!user) return reject(new Error('Firebase user not found'));
          resolve({
            uid:     user.localId,
            email:   user.email   || null,
            name:    user.displayName || user.email?.split('@')[0] || 'Google User',
            picture: user.photoUrl || null,
          });
        } catch (e) {
          reject(new Error('Failed to parse Firebase REST response'));
        }
      });
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

/**
 * Verify a Firebase ID token — tries Admin SDK first, falls back to REST API.
 * @param {string} idToken
 * @returns {Promise<{ uid, email, name, picture }>}
 */
async function verifyFirebaseToken(idToken) {
  const hasAdmin = tryInitFirebaseAdmin();

  if (hasAdmin) {
    const decoded = await getAuth().verifyIdToken(idToken, true);
    return {
      uid:     decoded.uid,
      email:   decoded.email   || null,
      name:    decoded.name    || decoded.email?.split('@')[0] || 'Google User',
      picture: decoded.picture || null,
    };
  }

  // Fallback to REST API verification
  console.info('[googleAuthService] Using REST API fallback for token verification (no service account configured)');
  return verifyViaRestApi(idToken);
}

async function deleteFirebaseUser(uid) {
  if (!uid) return;
  if (!tryInitFirebaseAdmin()) {
    throw new Error('Firebase Admin is required to remove a linked Firebase account');
  }

  try {
    await getAuth().deleteUser(uid);
  } catch (err) {
    if (err.code !== 'auth/user-not-found') throw err;
  }
}

module.exports = { verifyFirebaseToken, deleteFirebaseUser };
