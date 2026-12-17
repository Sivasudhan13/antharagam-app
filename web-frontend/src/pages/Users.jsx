import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../components/Table';
import Badge from '../components/Badge';
import Pagination from '../components/Pagination';
import Modal from '../components/Modal';
import { getUsers, suspendUser, banUser, unbanUser } from '../api/admin';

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

function formatDate(v) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString();
}

export default function Users() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState({ role: '', status: '', q: '' });
  const [qInput, setQInput] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ rows: [], pagination: { page: 1, totalPages: 1 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banTarget, setBanTarget] = useState(null);
  const [banReason, setBanReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  // Debounce the search box into the q filter (avoids a request per keystroke).
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === qInput ? f : { ...f, q: qInput }));
    }, 400);
    return () => clearTimeout(t);
  }, [qInput]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getUsers({
      page,
      limit: 20,
      role: filters.role || undefined,
      status: filters.status || undefined,
      q: filters.q || undefined,
    })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            (err && err.response && err.response.data && err.response.data.message) ||
              'Failed to load users.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, filters.role, filters.status, filters.q]);

  const reload = () => {
    setLoading(true);
    setError('');
    getUsers({
      page,
      limit: 20,
      role: filters.role || undefined,
      status: filters.status || undefined,
      q: filters.q || undefined,
    })
      .then(setData)
      .catch((err) =>
        setError(
          (err && err.response && err.response.data && err.response.data.message) ||
            'Failed to load users.'
        )
      )
      .finally(() => setLoading(false));
  };

  const handleSuspend = async (id) => {
    setActionError('');
    setBusy(true);
    try {
      await suspendUser(id);
      reload();
    } catch (err) {
      setActionError(
        (err && err.response && err.response.data && err.response.data.message) || 'Failed to suspend user.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUnban = async (id) => {
    setActionError('');
    setBusy(true);
    try {
      await unbanUser(id);
      reload();
    } catch (err) {
      setActionError(
        (err && err.response && err.response.data && err.response.data.message) || 'Failed to unban user.'
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmBan = async () => {
    if (!banTarget) return;
    setActionError('');
    setBusy(true);
    try {
      await banUser(banTarget._id, banReason);
      setBanTarget(null);
      setBanReason('');
      reload();
    } catch (err) {
      setActionError(
        (err && err.response && err.response.data && err.response.data.message) || 'Failed to ban user.'
      );
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'name', header: 'Name', render: (r) => r.name || '—' },
    { key: 'phone', header: 'Phone', render: (r) => r.phone || '—' },
    { key: 'role', header: 'Role', render: (r) => <RolePill role={r.role} /> },
    { key: 'status', header: 'Status', render: (r) => <Badge status={r.status} /> },
    {
      key: 'balance',
      header: 'Coin / Earnings',
      render: (r) => (r.role === 'male' ? r.coinBalance : r.earningsBalance) ?? '—',
    },
    { key: 'totalCalls', header: 'Calls', render: (r) => r.totalCalls ?? 0 },
    { key: 'createdAt', header: 'Joined', render: (r) => formatDate(r.createdAt) },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => navigate(`/users/${r._id}`)}
            className="rounded-md border border-gray-200 px-2 py-1 text-xs hover:bg-gray-50"
          >
            View
          </button>
          <button
            disabled={busy}
            onClick={() => handleSuspend(r._id)}
            className="rounded-md border border-amber-200 px-2 py-1 text-xs text-amber-700 hover:bg-amber-50 disabled:opacity-50"
          >
            Suspend
          </button>
          {r.status === 'banned' ? (
            <button
              disabled={busy}
              onClick={() => handleUnban(r._id)}
              className="rounded-md border border-green-200 px-2 py-1 text-xs text-green-700 hover:bg-green-50 disabled:opacity-50"
            >
              Unban
            </button>
          ) : (
            <button
              disabled={busy}
              onClick={() => {
                setBanTarget(r);
                setBanReason('');
              }}
              className="rounded-md border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Ban
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-800">Users</h2>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <select
          value={filters.role}
          onChange={(e) => {
            setFilters((f) => ({ ...f, role: e.target.value }));
            setPage(1);
          }}
          className="rounded-md border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="">All Roles</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
          <option value="admin">Admin</option>
        </select>
        <select
          value={filters.status}
          onChange={(e) => {
            setFilters((f) => ({ ...f, status: e.target.value }));
            setPage(1);
          }}
          className="rounded-md border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="banned">Banned</option>
        </select>
        <input
          value={qInput}
          onChange={(e) => setQInput(e.target.value)}
          placeholder="Search name or phone…"
          className="min-w-[14rem] flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm"
        />
      </div>

      {actionError ? <p className="text-sm text-red-600">{actionError}</p> : null}

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
        </div>
      ) : error ? (
        <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">{error}</div>
      ) : (
        <>
          <Table
            columns={columns}
            rows={data.rows}
            emptyText="No users match these filters."
            onRowClick={(row) => navigate(`/users/${row._id}`)}
          />
          <Pagination
            page={data.pagination?.page || 1}
            totalPages={data.pagination?.totalPages || 1}
            onPageChange={setPage}
          />
        </>
      )}

      <Modal
        open={!!banTarget}
        onClose={() => setBanTarget(null)}
        title={`Ban ${banTarget?.name || 'user'}`}
      >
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
            onClick={() => setBanTarget(null)}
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
