import { useEffect, useState } from 'react';
import Table from '../components/Table';
import Pagination from '../components/Pagination';
import Modal from '../components/Modal';
import { getVerifications, approveVerification, rejectVerification } from '../api/admin';

function formatDateTime(v) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

export default function Verifications() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ rows: [], pagination: { page: 1, totalPages: 1 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [allowResubmit, setAllowResubmit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    getVerifications({ page, limit: 20 })
      .then(setData)
      .catch((err) =>
        setError(
          (err && err.response && err.response.data && err.response.data.message) ||
            'Failed to load verifications.'
        )
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const handleApprove = async (userId) => {
    setActionError('');
    setBusy(true);
    try {
      await approveVerification(userId);
      load();
    } catch (err) {
      setActionError(
        (err && err.response && err.response.data && err.response.data.message) ||
          'Failed to approve verification.'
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
      await rejectVerification(rejectTarget._id, { reason, allowResubmit });
      setRejectTarget(null);
      setReason('');
      setAllowResubmit(false);
      load();
    } catch (err) {
      setActionError(
        (err && err.response && err.response.data && err.response.data.message) ||
          'Failed to reject verification.'
      );
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'name', header: 'Name', render: (r) => r.name || '—' },
    { key: 'phone', header: 'Phone', render: (r) => r.phone || '—' },
    { key: 'language', header: 'Language', render: (r) => r.language || '—' },
    { key: 'createdAt', header: 'Submitted', render: (r) => formatDateTime(r.createdAt) },
    {
      key: 'voiceClipUrl',
      header: 'Voice Clip',
      render: (r) =>
        r.voiceClipUrl ? (
          <audio controls src={r.voiceClipUrl} className="h-8 w-full max-w-xs" />
        ) : (
          '—'
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-2">
          <button
            disabled={busy}
            onClick={() => handleApprove(r._id)}
            className="rounded-md bg-green-600 px-2 py-1 text-xs text-white hover:bg-green-700 disabled:opacity-50"
          >
            Approve
          </button>
          <button
            disabled={busy}
            onClick={() => {
              setRejectTarget(r);
              setReason('');
              setAllowResubmit(false);
            }}
            className="rounded-md border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            Reject
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-800">Verifications</h2>

      {actionError ? <p className="text-sm text-red-600">{actionError}</p> : null}

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
        </div>
      ) : error ? (
        <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">{error}</div>
      ) : (
        <>
          <Table columns={columns} rows={data.rows} emptyText="No pending verifications." />
          <Pagination
            page={data.pagination?.page || 1}
            totalPages={data.pagination?.totalPages || 1}
            onPageChange={setPage}
          />
        </>
      )}

      <Modal
        open={!!rejectTarget}
        onClose={() => setRejectTarget(null)}
        title={`Reject ${rejectTarget?.name || 'verification'}`}
      >
        <label className="mb-1 block text-sm font-medium text-gray-700">Reason</label>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          placeholder="Reason for rejection"
        />
        <label className="mt-3 flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={allowResubmit}
            onChange={(e) => setAllowResubmit(e.target.checked)}
          />
          Allow resubmit
        </label>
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
