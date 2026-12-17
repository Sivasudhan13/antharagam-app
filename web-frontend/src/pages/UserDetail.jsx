import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Badge from '../components/Badge';
import Table from '../components/Table';
import Modal from '../components/Modal';
import { getUserById, getCalls, suspendUser, banUser, unbanUser } from '../api/admin';

const ROLE_STYLES = {
  male: 'bg-blue-100 text-blue-700',
  female: 'bg-pink-100 text-pink-700',
  admin: 'bg-purple-100 text-purple-700',
};

function RolePill({ role }) {
  const cls = ROLE_STYLES[String(role || '').toLowerCase()] || 'bg-gray-100 text-gray-700';
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {role || '—'}
    </span>
  );
}

function avatarFor(user) {
  if (user && user.avatar) return user.avatar;
  const role = String((user && user.role) || '').toLowerCase();
  if (role === 'female') return '👩';
  if (role === 'admin') return '🛡️';
  return '🧑';
}

function maskAccount(num) {
  const s = String(num || '');
  if (s.length <= 4) return s;
  return `•••• ${s.slice(-4)}`;
}

function formatDateTime(v) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

const callColumns = [
  { key: 'caller', header: 'Caller', render: (r) => (r.caller ? r.caller.name : '—') },
  { key: 'receiver', header: 'Receiver', render: (r) => (r.receiver ? r.receiver.name : '—') },
  { key: 'callType', header: 'Type', render: (r) => r.callType || '—' },
  { key: 'durationSeconds', header: 'Duration', render: (r) => `${r.durationSeconds || 0}s` },
  { key: 'status', header: 'Status', render: (r) => <Badge status={r.status} /> },
  { key: 'createdAt', header: 'Date', render: (r) => formatDateTime(r.createdAt) },
];

export default function UserDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [user, setUser] = useState(null);
  const [calls, setCalls] = useState([]);
  const [callsLoading, setCallsLoading] = useState(true);
  const [callsError, setCallsError] = useState('');
  const [banOpen, setBanOpen] = useState(false);
  const [banReason, setBanReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const loadUser = () => {
    setLoading(true);
    setError('');
    getUserById(id)
      .then(setUser)
      .catch((err) =>
        setError(
          (err && err.response && err.response.data && err.response.data.message) ||
            'Failed to load user.'
        )
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadUser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    let active = true;
    setCallsLoading(true);
    setCallsError('');
    getCalls({ page: 1, limit: 100 })
      .then((res) => {
        if (!active) return;
        const matched = (res.rows || []).filter(
          (c) =>
            (c.caller && String(c.caller._id) === id) ||
            (c.receiver && String(c.receiver._id) === id)
        );
        setCalls(matched.slice(0, 10));
      })
      .catch((err) => {
        if (!active) return;
        setCallsError(
          (err && err.response && err.response.data && err.response.data.message) ||
            'Failed to load call history.'
        );
      })
      .finally(() => {
        if (active) setCallsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const runAction = async (fn, failMsg) => {
    setActionError('');
    setBusy(true);
    try {
      await fn();
      loadUser();
    } catch (err) {
      setActionError(
        (err && err.response && err.response.data && err.response.data.message) || failMsg
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmBan = async () => {
    setActionError('');
    setBusy(true);
    try {
      await banUser(id, banReason);
      setBanOpen(false);
      setBanReason('');
      loadUser();
    } catch (err) {
      setActionError(
        (err && err.response && err.response.data && err.response.data.message) || 'Failed to ban user.'
      );
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
      </div>
    );
  }

  if (error) {
    return <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">{error}</div>;
  }

  if (!user) {
    return <div className="rounded-md bg-gray-50 p-4 text-sm text-gray-500">User not found.</div>;
  }

  const bank = user.bankDetails || null;
  const showBank = user.role === 'female' && bank;

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate('/users')}
        className="text-sm text-accent hover:underline"
      >
        ← Back to Users
      </button>

      {actionError ? <p className="text-sm text-red-600">{actionError}</p> : null}

      {/* Profile card */}
      <div className="flex items-start gap-4 rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="text-5xl leading-none">{avatarFor(user)}</div>
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-semibold text-gray-900">{user.name || '—'}</h2>
            <RolePill role={user.role} />
            <Badge status={user.status} />
          </div>
          <p className="mt-1 text-sm text-gray-600">Phone: {user.phone || '—'}</p>
          <p className="text-sm text-gray-600">Joined: {formatDateTime(user.createdAt)}</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
          <p className="text-sm font-medium text-gray-500">
            {user.role === 'male' ? 'Coin Balance' : 'Earnings Balance'}
          </p>
          <p className="mt-1 text-2xl font-semibold text-gray-900">
            {user.role === 'male' ? user.coinBalance : user.earningsBalance ?? '—'}
          </p>
        </div>
        <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
          <p className="text-sm font-medium text-gray-500">Total Calls</p>
          <p className="mt-1 text-2xl font-semibold text-gray-900">{user.totalCalls ?? 0}</p>
        </div>
        <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
          <p className="text-sm font-medium text-gray-500">Total Call Minutes</p>
          <p className="mt-1 text-2xl font-semibold text-gray-900">{user.totalCallMinutes ?? 0}</p>
        </div>
        <div className="flex items-center justify-center rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy}
              onClick={() => runAction(() => suspendUser(id), 'Failed to suspend user.')}
              className="rounded-md border border-amber-200 px-3 py-1.5 text-sm text-amber-700 hover:bg-amber-50 disabled:opacity-50"
            >
              Suspend
            </button>
            {user.status === 'banned' ? (
              <button
                disabled={busy}
                onClick={() => runAction(() => unbanUser(id), 'Failed to unban user.')}
                className="rounded-md border border-green-200 px-3 py-1.5 text-sm text-green-700 hover:bg-green-50 disabled:opacity-50"
              >
                Unban
              </button>
            ) : (
              <button
                disabled={busy}
                onClick={() => {
                  setBanReason('');
                  setBanOpen(true);
                }}
                className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Ban
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bank details (female only) */}
      {showBank ? (
        <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-gray-700">Bank Details</h3>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-gray-500">Account Holder</dt>
              <dd className="text-sm text-gray-900">{bank.accountHolderName || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Bank Name</dt>
              <dd className="text-sm text-gray-900">{bank.bankName || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Account Number</dt>
              <dd className="text-sm text-gray-900">{maskAccount(bank.accountNumber)}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">IFSC Code</dt>
              <dd className="text-sm text-gray-900">{bank.ifscCode || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">UPI ID</dt>
              <dd className="text-sm text-gray-900">{bank.upiId || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Verified</dt>
              <dd className="text-sm text-gray-900">{bank.isVerified ? 'Yes' : 'No'}</dd>
            </div>
          </dl>
        </div>
      ) : null}

      {/* Call history */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">Recent Calls</h3>
          <p className="text-xs text-gray-400">
            Server has no per-user call filter; showing recent matches
          </p>
        </div>
        {callsLoading ? (
          <div className="flex h-32 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
          </div>
        ) : callsError ? (
          <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">{callsError}</div>
        ) : (
          <Table columns={callColumns} rows={calls} emptyText="No recent calls for this user." />
        )}
      </div>

      <Modal open={banOpen} onClose={() => setBanOpen(false)} title={`Ban ${user.name || 'user'}`}>
        <label className="mb-1 block text-sm font-medium text-gray-700">Reason</label>
        <textarea
          value={banReason}
          onChange={(e) => setBanReason(e.target.value)}
          rows={3}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          placeholder="Reason for ban (optional)"
        />
        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={() => setBanOpen(false)}
            className="rounded-md border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            disabled={busy}
            onClick={confirmBan}
            className="rounded-md bg-red-600 px-3 py-1.5 text-sm text-white hover:bg-red-700 disabled:opacity-50"
          >
            {busy ? 'Banning…' : 'Ban User'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
