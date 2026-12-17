import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import StatCard from '../components/StatCard';
import Table from '../components/Table';
import Badge from '../components/Badge';
import Pagination from '../components/Pagination';
import Modal from '../components/Modal';
import { getFeedbacks, updateFeedbackStatus } from '../api/admin';

const STATUS_TABS = [
  { label: 'All', value: '' },
  { label: 'Open', value: 'open' },
  { label: 'In Review', value: 'in_review' },
  { label: 'Resolved', value: 'resolved' },
  { label: 'Closed', value: 'closed' },
];

const CATEGORY_OPTIONS = [
  { label: 'All Categories', value: '' },
  { label: 'Bug', value: 'bug' },
  { label: 'Suggestion', value: 'suggestion' },
  { label: 'Account Issue', value: 'account_issue' },
  { label: 'Other', value: 'other' },
];

function fmt(v) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

function trunc(str, len) {
  if (!str) return '—';
  return str.length > len ? str.slice(0, len) + '…' : str;
}

function buildCategoryChart(rows) {
  const counts = { bug: 0, suggestion: 0, account_issue: 0, other: 0 };
  (rows || []).forEach((r) => {
    const k = r.category || 'other';
    if (k in counts) counts[k] += 1;
    else counts.other += 1;
  });
  return [
    { name: 'Bug', count: counts.bug },
    { name: 'Suggestion', count: counts.suggestion },
    { name: 'Account Issue', count: counts.account_issue },
    { name: 'Other', count: counts.other },
  ];
}

export default function Feedback() {
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ rows: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reviewTarget, setReviewTarget] = useState(null);
  const [modalStatus, setModalStatus] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [allRows, setAllRows] = useState([]);

  const load = () => {
    setLoading(true);
    setError('');
    Promise.all([
      getFeedbacks({ page, limit: 20, status: status || undefined, category: category || undefined }),
      getFeedbacks({ page: 1, limit: 200 }),
    ])
      .then(([paged, all]) => {
        setData(paged);
        setAllRows(all.rows || []);
      })
      .catch((err) =>
        setError(
          (err && err.response && err.response.data && err.response.data.message) ||
            'Failed to load feedbacks.'
        )
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status, category]);

  const openReview = (row) => {
    setReviewTarget(row);
    setModalStatus(row.status || 'open');
    setAdminNote(row.adminNote || '');
    setActionError('');
  };

  const saveReview = async () => {
    if (!reviewTarget) return;
    setBusy(true);
    setActionError('');
    try {
      await updateFeedbackStatus(reviewTarget._id, { status: modalStatus, adminNote });
      setReviewTarget(null);
      load();
    } catch (err) {
      setActionError(
        (err && err.response && err.response.data && err.response.data.message) ||
          'Failed to update feedback.'
      );
    } finally {
      setBusy(false);
    }
  };

  const statusCounts = { open: 0, in_review: 0, resolved: 0, closed: 0 };
  allRows.forEach((r) => {
    const k = r.status || 'open';
    if (k in statusCounts) statusCounts[k] += 1;
  });
  const categoryChart = buildCategoryChart(allRows);

  const columns = [
    { key: 'user', header: 'User', render: (r) => r.user ? `${r.user.name} / ${r.user.phone}` : '—' },
    { key: 'category', header: 'Category', render: (r) => <Badge status={r.category || 'other'} /> },
    { key: 'subject', header: 'Subject', render: (r) => trunc(r.subject, 60) },
    { key: 'message', header: 'Message', render: (r) => trunc(r.message, 80) },
    { key: 'status', header: 'Status', render: (r) => <Badge status={r.status || 'open'} /> },
    { key: 'adminNote', header: 'Admin Note', render: (r) => trunc(r.adminNote, 60) },
    { key: 'createdAt', header: 'Submitted At', render: (r) => fmt(r.createdAt) },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <button
          onClick={() => openReview(r)}
          className="rounded-md bg-accent px-2 py-1 text-xs text-white hover:bg-accentLight"
        >
          Review
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-gray-800">Feedback</h2>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard title="Open" value={statusCounts.open} icon="📬" />
        <StatCard title="In Review" value={statusCounts.in_review} icon="🔍" />
        <StatCard title="Resolved" value={statusCounts.resolved} icon="✅" />
        <StatCard title="Closed" value={statusCounts.closed} icon="🔒" />
      </div>

      <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
        <h3 className="mb-1 text-sm font-semibold text-gray-700">By Category</h3>
        <p className="mb-3 text-xs text-gray-400">Based on most recent 200 records</p>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={categoryChart}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="count" fill="#9333EA" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value || 'all'}
            onClick={() => { setStatus(tab.value); setPage(1); }}
            className={`rounded-md border px-3 py-1.5 text-sm ${
              status === tab.value
                ? 'border-accent bg-accent text-white'
                : 'border-gray-200 hover:bg-gray-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <label className="text-sm text-gray-600">Category:</label>
        <select
          value={category}
          onChange={(e) => { setCategory(e.target.value); setPage(1); }}
          className="rounded-md border border-gray-300 px-3 py-1.5 text-sm"
        >
          {CATEGORY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {actionError && <p className="text-sm text-red-600">{actionError}</p>}

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
        </div>
      ) : error ? (
        <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">{error}</div>
      ) : (
        <>
          <Table columns={columns} rows={data.rows} emptyText="No feedback found." />
          <Pagination
            page={data.pagination?.page || 1}
            totalPages={data.pagination?.totalPages || 1}
            onPageChange={setPage}
          />
        </>
      )}

      <Modal
        open={!!reviewTarget}
        onClose={() => setReviewTarget(null)}
        title="Review Feedback"
      >
        {reviewTarget && (
          <div className="space-y-3">
            <div>
              <p className="text-xs text-gray-400">User</p>
              <p className="text-sm font-medium text-gray-800">
                {reviewTarget.user ? `${reviewTarget.user.name} (${reviewTarget.user.phone})` : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Subject</p>
              <p className="text-sm font-semibold text-gray-900">{reviewTarget.subject || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Message</p>
              <p className="text-sm text-gray-700 whitespace-pre-wrap">{reviewTarget.message || '—'}</p>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
              <select
                value={modalStatus}
                onChange={(e) => setModalStatus(e.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="open">Open</option>
                <option value="in_review">In Review</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Admin Note</label>
              <textarea
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                rows={3}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                placeholder="Optional note visible to the user…"
              />
            </div>
            {actionError && <p className="text-sm text-red-600">{actionError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setReviewTarget(null)}
                className="rounded-md border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                disabled={busy}
                onClick={saveReview}
                className="rounded-md bg-accent px-3 py-1.5 text-sm text-white hover:bg-accentLight disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
