import { useEffect, useState } from 'react';
import Table from '../components/Table';
import Badge from '../components/Badge';
import Pagination from '../components/Pagination';
import Modal from '../components/Modal';
import { getWithdrawals, approveWithdrawal, rejectWithdrawal, reviewWithdrawal } from '../api/admin';

const TABS = [
  { label: 'All', value: '' },
  { label: 'Requested', value: 'requested' },
  { label: 'Under Review', value: 'under_review' },
  { label: 'Processing', value: 'processing' },
  { label: 'Paid', value: 'paid' },
  { label: 'Rejected', value: 'rejected' },
];

function formatDateTime(v) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

function bankLabel(bankSnapshot) {
  if (!bankSnapshot) return '—';
  const name = bankSnapshot.bankName || '—';
  const masked = String(bankSnapshot.maskedAccount || '');
  const last4 = masked.length <= 4 ? masked : masked.slice(-4);
  return last4 ? `${name} ••${last4}` : name;
}

export default function Withdrawals() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ rows: [], pagination: { page: 1, totalPages: 1 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [approveTarget, setApproveTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [payoutReference, setPayoutReference] = useState('');
  const [payoutMethod, setPayoutMethod] = useState('imps');
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    getWithdrawals({ page, limit: 20, status: status || undefined })
      .then(setData)
      .catch((err) =>
        setError(
          (err && err.response && err.response.data && err.response.data.message) ||
            'Failed to load withdrawals.'
        )
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status]);

  const confirmApprove = async () => {
    if (!approveTarget || !payoutReference.trim()) return;
    setActionError('');
    setBusy(true);
    try {
      await approveWithdrawal(approveTarget._id, {
        payoutReference: payoutReference.trim(),
        payoutMethod: payoutMethod || undefined,
      });
      setApproveTarget(null);
      setPayoutReference('');
      setPayoutMethod('imps');
      load();
    } catch (err) {
      setActionError(
        (err && err.response && err.response.data && err.response.data.message) ||
          'Failed to approve withdrawal.'
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmReject = async () => {
    if (!rejectTarget) return;
    setActionError('');
    setBusy(true);
    try {
      await rejectWithdrawal(rejectTarget._id, { reason: rejectReason });
      setRejectTarget(null);
      setRejectReason('');
      load();
    } catch (err) {
      setActionError(
        (err && err.response && err.response.data && err.response.data.message) ||
          'Failed to reject withdrawal.'
      );
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'refId', header: 'Ref ID', render: (r) => r.refId || '—' },
    { key: 'user', header: 'Creator', render: (r) => (r.user ? r.user.name : '—') },
    { key: 'phone', header: 'Phone', render: (r) => (r.user ? r.user.phone : '—') },
    { key: 'requestedAmount', header: 'Amount', render: (r) => `₹${r.requestedAmount ?? 0}` },
    { key: 'tdsAmount', header: 'TDS', render: (r) => `₹${r.tdsAmount ?? 0}` },
    { key: 'netAmount', header: 'Net', render: (r) => `₹${r.netAmount ?? 0}` },
    { key: 'bank', header: 'Bank', render: (r) => bankLabel(r.bankSnapshot) },
    { key: 'requestedAt', header: 'Requested At', render: (r) => formatDateTime(r.requestedAt || r.createdAt) },
    { key: 'status', header: 'Status', render: (r) => <Badge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-2">
          <button
            disabled={busy || !['requested','under_review'].includes(r.status)}
            onClick={() => {
              setApproveTarget(r);
              setPayoutReference('');
              setPayoutMethod('imps');
            }}
            className="rounded-md bg-green-600 px-2 py-1 text-xs text-white hover:bg-green-700 disabled:opacity-40"
            title={!['requested','under_review'].includes(r.status) ? 'Already paid or rejected' : ''}
          >
            Approve
          </button>
          {r.status === 'requested' && (
            <button
              disabled={busy}
              onClick={async () => { setBusy(true); try { await reviewWithdrawal(r._id); load(); } catch {} finally { setBusy(false); } }}
              className="rounded-md bg-blue-600 px-2 py-1 text-xs text-white hover:bg-blue-700 disabled:opacity-40"
            >
              Review
            </button>
          )}
          <button
            disabled={busy || r.status === 'paid' || r.status === 'rejected'}
            onClick={() => {
              setRejectTarget(r);
              setRejectReason('');
            }}
            className="rounded-md border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-40"
          >
            Reject
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-800">Withdrawals</h2>

      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.value || 'all'}
            onClick={() => {
              setStatus(tab.value);
              setPage(1);
            }}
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

      {actionError ? <p className="text-sm text-red-600">{actionError}</p> : null}

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
        </div>
      ) : error ? (
        <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">{error}</div>
      ) : (
        <>
          <Table columns={columns} rows={data.rows} emptyText="No withdrawals found." />
          <Pagination
            page={data.pagination?.page || 1}
            totalPages={data.pagination?.totalPages || 1}
            onPageChange={setPage}
          />
        </>
      )}

      <Modal
        open={!!approveTarget}
        onClose={() => setApproveTarget(null)}
        title={`Approve withdrawal ${approveTarget?.refId || ''}`}
      >
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Payout Reference <span className="text-red-600">*</span>
        </label>
        <input
          value={payoutReference}
          onChange={(e) => setPayoutReference(e.target.value)}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          placeholder="e.g. UTR123456789"
        />
        <label className="mt-3 mb-1 block text-sm font-medium text-gray-700">Payout Method</label>
        <select
          value={payoutMethod}
          onChange={(e) => setPayoutMethod(e.target.value)}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="imps">IMPS</option>
          <option value="neft">NEFT</option>
          <option value="rtgs">RTGS</option>
          <option value="upi">UPI</option>
        </select>
        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={() => setApproveTarget(null)}
            className="rounded-md border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            disabled={busy || !payoutReference.trim()}
            onClick={confirmApprove}
            className="rounded-md bg-green-600 px-3 py-1.5 text-sm text-white hover:bg-green-700 disabled:opacity-50"
          >
            {busy ? 'Approving…' : 'Approve & Mark Paid'}
          </button>
        </div>
      </Modal>

      <Modal
        open={!!rejectTarget}
        onClose={() => setRejectTarget(null)}
        title={`Reject withdrawal ${rejectTarget?.refId || ''}`}
      >
        <label className="mb-1 block text-sm font-medium text-gray-700">Reason</label>
        <textarea
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          rows={3}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          placeholder="Reason for rejection"
        />
        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={() => setRejectTarget(null)}
            className="rounded-md border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            disabled={busy}
            onClick={confirmReject}
            className="rounded-md bg-red-600 px-3 py-1.5 text-sm text-white hover:bg-red-700 disabled:opacity-50"
          >
            {busy ? 'Rejecting…' : 'Reject'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
