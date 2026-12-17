import api from './client';

// Auth ---------------------------------------------------------------------

export async function adminLogin(email, password) {
  const res = await api.post('/auth/admin-login', { email, password });
  return res.data.data;
}

// Dashboard ----------------------------------------------------------------

export async function getDashboard() {
  const res = await api.get('/admin/dashboard');
  return res.data.data;
}

// Users --------------------------------------------------------------------

export async function getUsers({ page = 1, limit = 20, role, status, q } = {}) {
  const params = { page, limit };
  if (role) params.role = role;
  if (status) params.status = status;
  if (q) params.q = q;
  const res = await api.get('/admin/users', { params });
  return { rows: res.data.data, pagination: res.data.pagination };
}

export async function getUserById(id) {
  const res = await api.get(`/admin/users/${id}`);
  return res.data.data;
}

export async function suspendUser(id) {
  const res = await api.put(`/admin/users/${id}/suspend`);
  return res.data.data;
}

export async function banUser(id, reason) {
  const res = await api.put(`/admin/users/${id}/ban`, { reason });
  return res.data.data;
}

export async function unbanUser(id) {
  const res = await api.put(`/admin/users/${id}/unban`);
  return res.data.data;
}

// Verifications ------------------------------------------------------------

export async function getVerifications({ page = 1, limit = 20 } = {}) {
  const res = await api.get('/admin/verifications', { params: { page, limit } });
  return { rows: res.data.data, pagination: res.data.pagination };
}

export async function approveVerification(userId) {
  const res = await api.put(`/admin/verifications/${userId}/approve`);
  return res.data.data;
}

export async function rejectVerification(userId, { reason, allowResubmit } = {}) {
  const res = await api.put(`/admin/verifications/${userId}/reject`, { reason, allowResubmit });
  return res.data.data;
}

// Withdrawals --------------------------------------------------------------

export async function getWithdrawals({ page = 1, limit = 20, status } = {}) {
  const params = { page, limit };
  if (status) params.status = status;
  const res = await api.get('/admin/withdrawals', { params });
  return { rows: res.data.data, pagination: res.data.pagination };
}

export async function approveWithdrawal(id, { payoutReference, payoutMethod } = {}) {
  const res = await api.put(`/admin/withdrawals/${id}/approve`, { payoutReference, payoutMethod });
  return res.data.data;
}

export async function reviewWithdrawal(id) {
  const res = await api.put(`/admin/withdrawals/${id}/review`);
  return res.data.data;
}

export async function rejectWithdrawal(id, { reason } = {}) {
  const res = await api.put(`/admin/withdrawals/${id}/reject`, { reason });
  return res.data.data;
}

// Calls ---------------------------------------------------------------------

export async function getCalls({ page = 1, limit = 20, status } = {}) {
  const params = { page, limit };
  if (status) params.status = status;
  const res = await api.get('/admin/calls', { params });
  return { rows: res.data.data, pagination: res.data.pagination };
}

// Transactions --------------------------------------------------------------

export async function getTransactions({ page = 1, limit = 20, type } = {}) {
  const params = { page, limit };
  if (type) params.type = type;
  const res = await api.get('/admin/transactions', { params });
  return { rows: res.data.data, pagination: res.data.pagination };
}

// Feedback ----------------------------------------------------------------

export async function getFeedbacks({ page = 1, limit = 20, status, category } = {}) {
  const params = { page, limit };
  if (status) params.status = status;
  if (category) params.category = category;
  const res = await api.get('/feedback', { params });
  return { rows: res.data.data, pagination: res.data.pagination };
}

export async function updateFeedbackStatus(id, { status, adminNote } = {}) {
  const res = await api.put(`/feedback/${id}/status`, { status, adminNote });
  return res.data.data;
}

export async function getCallAnalytics({ days = 30 } = {}) {
  const res = await api.get('/admin/call-analytics', { params: { days } });
  return res.data.data;
}

// Female Verification -------------------------------------------------------

export async function getFemaleUsers({ page = 1, limit = 50, verificationStatus, expiringSoon } = {}) {
  const params = { page, limit, role: 'female' };
  if (verificationStatus) params.verificationStatus = verificationStatus;
  if (expiringSoon) params.expiringSoon = true;
  const res = await api.get('/admin/users', { params });
  return { rows: res.data.data, pagination: res.data.pagination };
}

export async function getUserCalls(id, { page = 1, limit = 20 } = {}) {
  const res = await api.get(`/admin/users/${id}/calls`, { params: { page, limit } });
  return res.data.data;
}

export async function verifyUser(id) {
  const res = await api.put(`/admin/users/${id}/verify`);
  return res.data.data;
}

export async function unverifyUser(id) {
  const res = await api.put(`/admin/users/${id}/unverify`);
  return res.data.data;
}

export async function getVoiceClipUrl(userId) {
  const res = await api.get(`/admin/users/${userId}/voice-clip`);
  return res.data.data; // { signedUrl, name }
}

export async function getVerificationVideoUrl(userId) {
  const res = await api.get(`/admin/users/${userId}/verification-video`);
  return res.data.data; // { signedUrl, name, isVideo }
}

// Bank Details -------------------------------------------------------------

export async function getUserBankDetails(id) {
  const res = await api.get(`/admin/users/${id}/bank`);
  return res.data.data;
}

export async function approveBankDetails(id) {
  const res = await api.put(`/admin/users/${id}/bank-approve`);
  return res.data.data;
}

// Reports ------------------------------------------------------------------

export async function getReports({ page = 1, limit = 20 } = {}) {
  const res = await api.get('/admin/reports', { params: { page, limit } });
  return { rows: res.data.data, pagination: res.data.pagination };
}

// Push Notifications --------------------------------------------------------

export async function broadcastNotification({ title, body, target }) {
  const res = await api.post('/admin/notify/broadcast', { title, body, target });
  return res.data.data;
}

// Settings
export async function getSettings() {
  const res = await api.get('/admin/settings');
  return res.data.data;
}
export async function updateSettings(data) {
  const res = await api.put('/admin/settings', data);
  return res.data.data;
}

// Coin Packages
export async function getCoinPackages() {
  const res = await api.get('/admin/coin-packages');
  return res.data.data;
}
export async function createCoinPackage(data) {
  const res = await api.post('/admin/coin-packages', data);
  return res.data.data;
}
export async function updateCoinPackage(id, data) {
  const res = await api.put(`/admin/coin-packages/${id}`, data);
  return res.data.data;
}
export async function deleteCoinPackage(id) {
  const res = await api.delete(`/admin/coin-packages/${id}`);
  return res.data.data;
}

// Offer Cards
export async function getOfferCards() {
  const res = await api.get('/admin/offer-cards');
  return res.data.data;
}
export async function createOfferCard(data) {
  const res = await api.post('/admin/offer-cards', data);
  return res.data.data;
}
export async function updateOfferCard(id, data) {
  const res = await api.put(`/admin/offer-cards/${id}`, data);
  return res.data.data;
}
export async function deleteOfferCard(id) {
  const res = await api.delete(`/admin/offer-cards/${id}`);
  return res.data.data;
}

// Gift Types
export async function getGiftTypes() { const r = await api.get('/admin/gift-types'); return r.data.data; }
export async function createGiftType(d) { const r = await api.post('/admin/gift-types', d); return r.data.data; }
export async function updateGiftType(id, d) { const r = await api.put(`/admin/gift-types/${id}`, d); return r.data.data; }
export async function deleteGiftType(id) { await api.delete(`/admin/gift-types/${id}`); }
export async function getGiftAnalytics() { const r = await api.get('/admin/gift-analytics'); return r.data.data; }
// Instruction Videos (renamed from Advertisements)
export async function getInstructionVideos() {
  const r = await api.get('/instruction-videos/admin');
  return r.data.data;
}

/**
 * Upload a new instruction video.
 * @param {FormData} formData  - must include 'video' file + metadata fields
 * @param {function} onProgress - (percent: number) => void
 */
export async function uploadInstructionVideo(formData, onProgress) {
  const r = await api.post('/instruction-videos/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (e) => {
      if (onProgress && e.total) {
        onProgress(Math.round((e.loaded * 100) / e.total));
      }
    },
  });
  return r.data.data;
}

export async function updateInstructionVideo(id, data) {
  const r = await api.put(`/instruction-videos/${id}`, data);
  return r.data.data;
}

/**
 * Replace the actual video file (keeps analytics, same document).
 * @param {string} id
 * @param {FormData} formData - must include 'video' file
 */
export async function replaceInstructionVideoFile(id, formData) {
  const r = await api.put(`/instruction-videos/${id}/replace`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return r.data.data;
}

export async function deleteInstructionVideo(id) {
  await api.delete(`/instruction-videos/${id}`);
}

// Legacy advertisement aliases (kept for backward compat — delegate to new functions)
export async function getAdvertisements()          { return getInstructionVideos(); }
export async function createAdvertisement(d)       { return uploadInstructionVideo(d); }
export async function updateAdvertisement(id, d)   { return updateInstructionVideo(id, d); }
export async function deleteAdvertisement(id)      { return deleteInstructionVideo(id); }
