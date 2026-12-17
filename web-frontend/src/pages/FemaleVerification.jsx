import { useEffect, useState } from 'react';
import {
  getFemaleUsers, getUserCalls,
  verifyUser, unverifyUser, suspendUser, banUser,
  getUserBankDetails, approveBankDetails,
  getVerificationVideoUrl,
  approveVerification, rejectVerification,
} from '../api/admin';

/* ── helpers ─────────────────────────────────────────────────────────────── */
function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
function fmtSeconds(secs) {
  if (!secs) return '0m 0s';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s}s`;
}

/* ── Verification status badge ───────────────────────────────────────────── */
function VerifBadge({ status }) {
  const map = {
    none:     'bg-gray-100 text-gray-600',
    pending:  'bg-yellow-100 text-yellow-700',
    approved: 'bg-green-100 text-green-700',
    rejected: 'bg-red-100 text-red-700',
  };
  const icons = { none: '—', pending: '⏳', approved: '✅', rejected: '❌' };
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${map[status] || map.none}`}>
      {icons[status] || '?'} {status || 'none'}
    </span>
  );
}

/* ── Verification Media Player ───────────────────────────────────────────── */
function VerificationMediaPlayer({ userId, hasVideo, hasVoice }) {
  const [url,     setUrl]     = useState(null);
  const [isVideo, setIsVideo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err,     setErr]     = useState('');

  async function load() {
    setLoading(true); setErr('');
    try {
      const data = await getVerificationVideoUrl(userId);
      setUrl(data.signedUrl);
      setIsVideo(data.isVideo);
    } catch (e) {
      setErr(e?.response?.data?.message || 'Failed to load');
    } finally { setLoading(false); }
  }

  if (!hasVideo && !hasVoice) {
    return (
      <div className="rounded-lg border border-dashed border-gray-200 p-4 text-center">
        <p className="text-sm text-gray-400 italic">No verification media uploaded yet.</p>
      </div>
    );
  }
  if (!url) {
    return (
      <button onClick={load} disabled={loading}
        className="rounded-lg bg-purple-100 px-4 py-2 text-sm font-medium text-purple-700 hover:bg-purple-200 disabled:opacity-50">
        {loading ? 'Loading…' : hasVideo ? '▶ Load Verification Video' : '▶ Load Voice Clip'}
      </button>
    );
  }
  return (
    <div className="rounded-lg border border-purple-200 bg-purple-50 p-3 space-y-2">
      {isVideo
        ? <video controls src={url} className="w-full rounded-lg max-h-72 bg-black" style={{ objectFit: 'contain' }} />
        : <audio controls src={url} className="w-full" style={{ height: 40 }} />
      }
      <p className="text-xs text-gray-500">
        {isVideo ? '🎥 Face verification video' : '🎙 Voice clip'} · signed URL · expires in 2h
      </p>
      {err && <p className="text-xs text-red-500">{err}</p>}
    </div>
  );
}

/* ── Main component ──────────────────────────────────────────────────────── */
export default function FemaleVerification() {
  const [users,         setUsers]         = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [activeTab,     setActiveTab]     = useState('all');
  const [selected,      setSelected]      = useState(null);
  const [callData,      setCallData]      = useState(null);
  const [callLoading,   setCallLoading]   = useState(false);
  const [bankData,      setBankData]      = useState(null);
  const [bankLoading,   setBankLoading]   = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => { fetchUsers(); }, [activeTab]); // eslint-disable-line

  async function fetchUsers() {
    setLoading(true);
    try {
      // Filter by verificationStatus based on active tab
      const params = {};
      if (activeTab === 'none')     params.verificationStatus = 'none';
      if (activeTab === 'pending')  params.verificationStatus = 'pending';
      if (activeTab === 'approved') params.verificationStatus = 'approved';
      if (activeTab === 'rejected') params.verificationStatus = 'rejected';
      const { rows } = await getFemaleUsers(params);
      setUsers(rows || []);
    } finally { setLoading(false); }
  }

  async function openModal(user) {
    setSelected(user); setCallData(null); setBankData(null);
    setCallLoading(true); setBankLoading(true);
    try { setCallData(await getUserCalls(user._id)); } finally { setCallLoading(false); }
    try { setBankData(await getUserBankDetails(user._id)); } catch { setBankData(null); } finally { setBankLoading(false); }
  }

  function closeModal() { setSelected(null); setCallData(null); setBankData(null); }

  async function doAction(fn, ...args) {
    setActionLoading(true);
    try {
      await fn(...args);
      await fetchUsers();
      if (selected) {
        const { rows } = await getFemaleUsers({});
        const refreshed = rows?.find(u => u._id === selected._id);
        if (refreshed) setSelected(refreshed);
      }
    } finally { setActionLoading(false); }
  }

  // Count by verificationStatus from the full (all-tab) list; re-fetched per tab so show totals from all
  const counts = { none: 0, pending: 0, approved: 0, rejected: 0 };
  users.forEach(u => { if (counts[u.verificationStatus] !== undefined) counts[u.verificationStatus]++; });

  const TABS = [
    { key: 'all',      label: 'All',      color: 'gray' },
    { key: 'none',     label: 'Not Submitted', color: 'gray' },
    { key: 'pending',  label: 'Pending Review', color: 'yellow' },
    { key: 'approved', label: 'Approved',  color: 'green' },
    { key: 'rejected', label: 'Rejected',  color: 'red' },
  ];

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-gray-800">Female User Verification</h2>
        <div className="flex gap-2 flex-wrap">
          <span className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-600">{counts.none} Not Submitted</span>
          <span className="rounded-full bg-yellow-100 px-3 py-1 text-sm text-yellow-700">{counts.pending} Pending</span>
          <span className="rounded-full bg-green-100 px-3 py-1 text-sm text-green-700">{counts.approved} Approved</span>
          <span className="rounded-full bg-red-100 px-3 py-1 text-sm text-red-700">{counts.rejected} Rejected</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-4 flex gap-1 border-b border-gray-200 overflow-x-auto">
        {TABS.map(t => (
          <button key={t.key} onClick={() => setActiveTab(t.key)}
            className={`whitespace-nowrap px-4 py-2 text-sm font-medium transition ${
              activeTab === t.key ? 'border-b-2 border-purple-600 text-purple-700' : 'text-gray-500 hover:text-gray-700'
            }`}>
            {t.label}
            {activeTab === t.key && users.length > 0 && (
              <span className="ml-1 text-xs text-gray-400">({users.length})</span>
            )}
          </button>
        ))}
      </div>

      {/* Table */}
      {loading ? (
        <div className="py-12 text-center text-gray-500">Loading…</div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3 text-left">Name</th>
                <th className="px-4 py-3 text-left">Phone</th>
                <th className="px-4 py-3 text-left">Registered</th>
                <th className="px-4 py-3 text-left">Verif Status</th>
                <th className="px-4 py-3 text-left">Has Video</th>
                <th className="px-4 py-3 text-left">Account</th>
                <th className="px-4 py-3 text-left">Calls</th>
                <th className="px-4 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {users.map(u => (
                <tr key={u._id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <button onClick={() => openModal(u)} className="font-medium text-purple-700 hover:underline">
                      {u.name}
                    </button>
                    {u.isGuest && <span className="ml-1 rounded-full bg-purple-100 px-1.5 py-0.5 text-xs text-purple-600">Guest</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{u.isGuest ? <em className="text-gray-400 text-xs">guest</em> : u.phone}</td>
                  <td className="px-4 py-3 text-gray-600">{fmtDate(u.createdAt)}</td>
                  <td className="px-4 py-3"><VerifBadge status={u.verificationStatus} /></td>
                  <td className="px-4 py-3">
                    {u.verificationVideoUrl
                      ? <span className="text-green-600 font-medium text-xs">🎥 Video</span>
                      : u.voiceClipUrl
                      ? <span className="text-blue-600 font-medium text-xs">🎙 Voice</span>
                      : <span className="text-gray-400 text-xs">None</span>}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      u.status === 'active' ? 'bg-green-100 text-green-700' :
                      u.status === 'suspended' ? 'bg-orange-100 text-orange-700' :
                      u.status === 'banned' ? 'bg-red-100 text-red-700' :
                      'bg-gray-100 text-gray-600'}`}>
                      {u.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{u.totalCalls ?? 0}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <button onClick={() => openModal(u)} className="rounded bg-blue-100 px-2 py-1 text-xs text-blue-700 hover:bg-blue-200">View</button>
                      {u.verificationStatus === 'pending' && <>
                        <button onClick={() => doAction(approveVerification, u._id)} disabled={actionLoading}
                          className="rounded bg-green-100 px-2 py-1 text-xs text-green-700 hover:bg-green-200 disabled:opacity-50">✅ Approve</button>
                        <button onClick={() => { const r = window.prompt('Rejection reason?'); if (r !== null) doAction(rejectVerification, u._id, { reason: r, allowResubmit: true }); }}
                          disabled={actionLoading} className="rounded bg-red-100 px-2 py-1 text-xs text-red-700 hover:bg-red-200 disabled:opacity-50">❌ Reject</button>
                      </>}
                      {u.verificationStatus === 'approved' && (
                        <button onClick={() => doAction(unverifyUser, u._id)} disabled={actionLoading}
                          className="rounded bg-gray-100 px-2 py-1 text-xs text-gray-600 hover:bg-gray-200 disabled:opacity-50">Revoke</button>
                      )}
                      <button onClick={() => doAction(suspendUser, u._id)} disabled={actionLoading}
                        className="rounded bg-orange-100 px-2 py-1 text-xs text-orange-700 hover:bg-orange-200 disabled:opacity-50">Suspend</button>
                      <button onClick={() => { const r = window.prompt('Ban reason?'); if (r !== null) doAction(banUser, u._id, r); }}
                        disabled={actionLoading} className="rounded bg-red-100 px-2 py-1 text-xs text-red-700 hover:bg-red-200 disabled:opacity-50">Ban</button>
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr><td colSpan={8} className="py-10 text-center text-gray-400">No users in this category</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={closeModal}>
          <div className="relative mt-10 w-full max-w-3xl rounded-xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
            <button onClick={closeModal} className="absolute right-4 top-4 text-gray-400 hover:text-gray-700 text-xl">✕</button>
            <div className="p-6">
              <h3 className="mb-4 text-lg font-semibold text-gray-800">User Detail — {selected.name}</h3>

              {/* Info grid */}
              <div className="mb-4 grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-4 text-sm">
                <div><span className="text-gray-500">Name:</span> <span className="font-medium">{selected.name}</span>
                  {selected.isGuest && <span className="ml-2 rounded-full bg-purple-100 px-1.5 py-0.5 text-xs text-purple-600">Guest</span>}
                </div>
                <div><span className="text-gray-500">Phone:</span> {selected.isGuest ? <em className="text-gray-400">guest</em> : selected.phone}</div>
                <div><span className="text-gray-500">Status:</span> {selected.status}</div>
                <div><span className="text-gray-500">Verification:</span> <VerifBadge status={selected.verificationStatus} /></div>
                <div><span className="text-gray-500">Registered:</span> {fmtDate(selected.createdAt)}</div>
                <div><span className="text-gray-500">Device ID:</span> <span className="break-all text-xs">{selected.deviceId || '—'}</span></div>
                {selected.rejectionReason && (
                  <div className="col-span-2 rounded bg-red-50 p-2 text-xs text-red-700">
                    <strong>Rejection reason:</strong> {selected.rejectionReason}
                  </div>
                )}
              </div>

              {/* Verification progress bar */}
              <div className="mb-4">
                <h4 className="mb-2 text-sm font-semibold text-gray-700">Verification Progress</h4>
                <div className="flex items-center gap-2">
                  {['Registered', 'Video Submitted', 'Under Review', 'Approved'].map((step, i) => {
                    const statusIdx = { none: 0, pending: 2, approved: 3, rejected: 1 }[selected.verificationStatus] ?? 0;
                    const hasVideo = !!(selected.verificationVideoUrl || selected.voiceClipUrl);
                    // Determine filled steps
                    let filled = 0;
                    if (selected.verificationStatus === 'none')     filled = 1;
                    if (selected.verificationStatus === 'pending')  filled = hasVideo ? 3 : 2;
                    if (selected.verificationStatus === 'approved') filled = 4;
                    if (selected.verificationStatus === 'rejected') filled = 1;
                    const isFilled = i < filled;
                    return (
                      <div key={step} className="flex flex-1 flex-col items-center">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${isFilled ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-400'}`}>
                          {i + 1}
                        </div>
                        {i < 3 && <div className={`h-1 w-full mt-0 ${isFilled && i < filled - 1 ? 'bg-purple-400' : 'bg-gray-200'}`} />}
                        <span className="mt-1 text-xs text-center text-gray-500 leading-tight">{step}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Verification Media */}
              <div className="mb-4">
                <h4 className="mb-2 text-sm font-semibold text-gray-700">🎥 Verification Media</h4>
                <VerificationMediaPlayer
                  userId={selected._id}
                  hasVideo={!!selected.verificationVideoUrl}
                  hasVoice={!!selected.voiceClipUrl}
                />
              </div>

              {/* Quick actions for pending */}
              {selected.verificationStatus === 'pending' && (
                <div className="mb-4 flex gap-3">
                  <button
                    onClick={() => doAction(approveVerification, selected._id)}
                    disabled={actionLoading}
                    className="flex-1 rounded-lg bg-green-600 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50">
                    ✅ Approve Verification
                  </button>
                  <button
                    onClick={() => { const r = window.prompt('Rejection reason (shown to user)?'); if (r !== null) doAction(rejectVerification, selected._id, { reason: r, allowResubmit: true }); }}
                    disabled={actionLoading}
                    className="flex-1 rounded-lg bg-red-500 py-2.5 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-50">
                    ❌ Reject &amp; Allow Resubmit
                  </button>
                </div>
              )}

              {/* Bank Details */}
              <div className="mb-4">
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-gray-700">🏦 Bank Details</h4>
                  {bankData?.bankDetails?.isVerified && (
                    <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">✓ Verified</span>
                  )}
                </div>
                {bankLoading ? (
                  <div className="text-center text-xs text-gray-400 p-3">Loading…</div>
                ) : bankData?.bankDetails ? (
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm space-y-1">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                      <div><span className="text-gray-500">Holder:</span> {bankData.bankDetails.accountHolderName || '—'}</div>
                      <div><span className="text-gray-500">Bank:</span> {bankData.bankDetails.bankName || '—'}</div>
                      <div><span className="text-gray-500">Account:</span> <span className="font-mono text-xs">{bankData.bankDetails.accountNumber || '—'}</span></div>
                      <div><span className="text-gray-500">IFSC:</span> <span className="font-mono text-xs">{bankData.bankDetails.ifscCode || '—'}</span></div>
                      <div><span className="text-gray-500">UPI:</span> {bankData.bankDetails.upiId || '—'}</div>
                      <div><span className="text-gray-500">PAN:</span> {bankData.bankDetails.panNumber || '—'}</div>
                    </div>
                    {!bankData.bankDetails.isVerified && (
                      <button onClick={() => doAction(approveBankDetails, selected._id)} disabled={actionLoading}
                        className="mt-2 w-full rounded-lg bg-green-600 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50">
                        ✅ Approve Bank Details
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-gray-200 p-3 text-center text-xs text-gray-400">No bank details yet</div>
                )}
              </div>

              {/* Call stats */}
              {callLoading ? (
                <div className="py-4 text-center text-gray-400">Loading call data…</div>
              ) : callData ? (
                <>
                  <div className="mb-4 grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-lg bg-purple-50 p-3">
                      <div className="text-2xl font-bold text-purple-700">{callData.stats?.totalCalls ?? 0}</div>
                      <div className="text-xs text-gray-500">Total Calls</div>
                    </div>
                    <div className="rounded-lg bg-blue-50 p-3">
                      <div className="text-2xl font-bold text-blue-700">{fmtSeconds(callData.stats?.totalSeconds)}</div>
                      <div className="text-xs text-gray-500">Duration</div>
                    </div>
                    <div className="rounded-lg bg-yellow-50 p-3">
                      <div className="text-2xl font-bold text-yellow-700">{callData.stats?.totalCoins ?? 0}</div>
                      <div className="text-xs text-gray-500">Coins Earned</div>
                    </div>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-gray-200">
                    <table className="min-w-full text-xs">
                      <thead className="bg-gray-50 text-gray-500">
                        <tr>
                          <th className="px-3 py-2 text-left">Caller</th>
                          <th className="px-3 py-2 text-left">Type</th>
                          <th className="px-3 py-2 text-left">Duration</th>
                          <th className="px-3 py-2 text-left">Coins</th>
                          <th className="px-3 py-2 text-left">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {(callData.calls || []).map(c => (
                          <tr key={c._id} className="hover:bg-gray-50">
                            <td className="px-3 py-2">{c.caller?.name ?? '—'}</td>
                            <td className="px-3 py-2">{c.callType}</td>
                            <td className="px-3 py-2">{fmtSeconds(c.durationSeconds)}</td>
                            <td className="px-3 py-2">{c.coinsDeducted ?? 0}</td>
                            <td className="px-3 py-2">{fmtDate(c.createdAt)}</td>
                          </tr>
                        ))}
                        {!(callData.calls?.length) && (
                          <tr><td colSpan={5} className="py-6 text-center text-gray-400">No calls</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : null}

              {/* General actions */}
              <div className="mt-5 flex flex-wrap gap-2 border-t border-gray-100 pt-4">
                <button onClick={() => doAction(suspendUser, selected._id)} disabled={actionLoading}
                  className="rounded bg-orange-500 px-4 py-2 text-sm text-white hover:bg-orange-600 disabled:opacity-50">Suspend</button>
                <button onClick={() => { const r = window.prompt('Ban reason?'); if (r !== null) doAction(banUser, selected._id, r); }}
                  disabled={actionLoading} className="rounded bg-red-500 px-4 py-2 text-sm text-white hover:bg-red-600 disabled:opacity-50">Ban</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
