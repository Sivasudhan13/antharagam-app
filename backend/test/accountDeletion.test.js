const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const mongoose = require('mongoose');

const User = require('../src/models/User');
const Call = require('../src/models/Call');
const CallReport = require('../src/models/CallReport');
const CoinTransaction = require('../src/models/CoinTransaction');
const EarningTransaction = require('../src/models/EarningTransaction');
const Feedback = require('../src/models/Feedback');
const GiftTransaction = require('../src/models/GiftTransaction');
const OTP = require('../src/models/OTP');
const Withdrawal = require('../src/models/Withdrawal');
const Advertisement = require('../src/models/Advertisement');
const googleAuth = require('../src/services/googleAuth.service');
const s3Service = require('../src/services/s3.service');
const logger = require('../src/utils/logger');
const { deleteAccount, AccountDeletionError } = require('../src/services/accountDeletion.service');

const originalMethods = new Map();
let events = [];
let state = {};

function patch(target, key, fn) {
  if (!originalMethods.has(`${target.modelName || target.constructor.name}.${key}`)) {
    originalMethods.set(`${target.modelName || target.constructor.name}.${key}`, {
      target,
      key,
      value: target[key],
    });
  }
  target[key] = fn;
}

function setup(overrides = {}) {
  events = [];
  state = {
    activeCall: null,
    pendingWithdrawal: null,
    firebaseError: null,
    storageError: null,
    ...overrides,
  };

  patch(Call, 'exists', async () => state.activeCall);
  patch(Withdrawal, 'exists', async () => state.pendingWithdrawal);
  patch(OTP, 'deleteOne', async () => { events.push('otp'); });
  patch(Call, 'deleteMany', async () => { events.push('calls'); });
  patch(CallReport, 'updateMany', async (filter, update) => {
    events.push({ type: 'reports', filter, update });
  });
  patch(Feedback, 'deleteMany', async () => { events.push('feedback'); });
  patch(CoinTransaction, 'updateMany', async (filter, update) => {
    events.push({ type: 'coins', filter, update });
  });
  patch(EarningTransaction, 'updateMany', async (filter, update) => {
    events.push({ type: 'earnings', filter, update });
  });
  patch(Withdrawal, 'updateMany', async (filter, update) => {
    events.push({ type: 'withdrawals', filter, update });
  });
  patch(Advertisement, 'updateMany', async () => { events.push('advertisements'); });
  patch(GiftTransaction, 'updateMany', async (filter, update) => {
    events.push({ type: 'gifts', filter, update });
  });
  patch(User, 'updateMany', async () => { events.push('user-references'); });
  patch(User, 'deleteOne', async () => {
    events.push('user');
    return { deletedCount: 1 };
  });

  patch(googleAuth, 'deleteFirebaseUser', async uid => {
    events.push({ type: 'firebase', uid });
    if (state.firebaseError) throw state.firebaseError;
  });
  patch(s3Service, 'deleteUserFiles', async keys => {
    events.push({ type: 'storage', keys });
    if (state.storageError) throw state.storageError;
  });
  patch(logger, 'error', () => {});
}

function makeUser(overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId(),
    phone: '5550101234',
    googleId: 'firebase-test-uid',
    voiceClipUrl: null,
    verificationVideoUrl: null,
    bankDetails: null,
    onCall: false,
    ...overrides,
  };
}

afterEach(() => {
  for (const { target, key, value } of originalMethods.values()) {
    target[key] = value;
  }
  originalMethods.clear();
});

test('deletes the user, removes media and cleans linked records while retaining minimal ledgers', async () => {
  setup();
  const user = makeUser();
  user.voiceClipUrl = `voice-clips/${user._id}_sample.wav`;

  await deleteAccount(user);

  assert.equal(events.at(-1), 'user');
  assert.ok(events.some(event => event.type === 'firebase' && event.uid === user.googleId));
  assert.ok(events.some(event => event.type === 'storage' && event.keys.length === 1));
  assert.ok(events.includes('otp'));
  assert.ok(events.includes('calls'));
  assert.ok(events.includes('feedback'));
  assert.ok(events.includes('advertisements'));
  assert.ok(events.includes('user-references'));

  const reports = events.filter(event => event.type === 'reports');
  assert.equal(reports.length, 2);
  assert.equal(reports[0].update.$set.description, '');
  assert.equal(reports[0].update.$set.call, null);
  assert.equal(reports[0].update.$set.user, reports[1].update.$set.reportedUser);

  const coinUpdate = events.find(event => event.type === 'coins');
  assert.deepEqual(Object.keys(coinUpdate.update.$unset).sort(), [
    'callId',
    'email',
    'note',
    'phone',
  ]);
  const withdrawalUpdate = events.find(event => event.type === 'withdrawals');
  assert.deepEqual(Object.keys(withdrawalUpdate.update.$unset).sort(), [
    'adminNote',
    'bankSnapshot',
    'rejectionReason',
  ]);
  assert.ok(withdrawalUpdate.update.$set.user instanceof mongoose.Types.ObjectId);
  const giftUpdates = events.filter(event => event.type === 'gifts');
  assert.equal(giftUpdates.length, 2);
  assert.ok(giftUpdates.every(event => event.update.$unset.call === 1));
});

test('blocks deletion while an active call exists', async () => {
  setup({ activeCall: { _id: new mongoose.Types.ObjectId() } });

  await assert.rejects(
    deleteAccount(makeUser()),
    error => error instanceof AccountDeletionError && error.statusCode === 409,
  );
  assert.equal(events.length, 0);
});

test('blocks deletion while a withdrawal is pending', async () => {
  setup({ pendingWithdrawal: { _id: new mongoose.Types.ObjectId() } });

  await assert.rejects(
    deleteAccount(makeUser()),
    error => error instanceof AccountDeletionError && error.statusCode === 409,
  );
  assert.equal(events.length, 0);
});

test('does not remove the account if linked Firebase cleanup fails', async () => {
  setup({ firebaseError: new Error('test failure') });

  await assert.rejects(
    deleteAccount(makeUser()),
    error => error instanceof AccountDeletionError && error.statusCode === 503,
  );
  assert.equal(events.filter(event => typeof event === 'string').length, 0);
});

test('does not remove the account if object storage cleanup fails', async () => {
  setup({ storageError: new Error('test failure') });

  await assert.rejects(
    deleteAccount(makeUser()),
    error => error instanceof AccountDeletionError && error.statusCode === 503,
  );
  assert.equal(events.filter(event => typeof event === 'string').length, 0);
});

test('fails closed when stored media is outside a recognized user-owned path', async () => {
  setup();

  await assert.rejects(
    deleteAccount(makeUser({ voiceClipUrl: 'https://storage.example/private.wav' })),
    error => error instanceof AccountDeletionError && error.statusCode === 503,
  );
  assert.equal(events.length, 0);
});
