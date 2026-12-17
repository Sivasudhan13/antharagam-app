import { useEffect, useState } from 'react';
import Table from '../components/Table';
import Badge from '../components/Badge';
import Pagination from '../components/Pagination';
import { getCalls } from '../api/admin';

// Backend call statuses are: initiated, ringing, connected, ended, missed,
// rejected, cancelled, failed. The UI exposes the common ones and maps
// "Active" to the backend "connected" value.
const STATUS_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'Ringing', value: 'ringing' },
  { label: 'Active', value: 'connected' },
  { label: 'Ended', value: 'ended' },
  { label: 'Missed', value: 'missed' },
];

const CALL_TYPE_OPTIONS = [
  { label: 'All Types', value: '' },
  { label: 'Audio', value: 'audio' },
  { label: 'Video', value: 'video' },
];

function formatDateTime(v) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

function shortCallId(callId) {
  const s = String(callId || '');
  return s.length > 10 ? `${s.slice(0, 8)}…` : s || '—';
}

export default function Calls() {
  const [status, setStatus] = useState('');
  const [callType, setCallType] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ rows: [], pagination: { page: 1, totalPages: 1 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getCalls({ page, limit: 20, status: status || undefined })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            (err && err.response && err.response.data && err.response.data.message) ||
              'Failed to load calls.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, status]);

  // callType is filtered client-side because the backend /admin/calls
  // endpoint only supports a status param.
  const filteredRows = (data.rows || []).filter((r) => {
    if (!callType) return true;
    return String(r.callType || '').toLowerCase() === callType;
  });

  const columns = [
    { key: 'callId', header: 'Call ID', render: (r) => shortCallId(r.callId) },
    { key: 'caller', header: 'Caller', render: (r) => (r.caller ? r.caller.name : '—') },
    { key: 'receiver', header: 'Receiver', render: (r) => (r.receiver ? r.receiver.name : '—') },
    { key: 'callType', header: 'Type', render: (r) => r.callType || '—' },
    { key: 'durationSeconds', header: 'Duration', render: (r) => `${r.durationSeconds || 0}s` },
    { key: 'coinsDeducted', header: 'Coins Deducted', render: (r) => r.coinsDeducted ?? '—' },
    { key: 'femaleEarned', header: 'Earned', render: (r) => r.femaleEarned ?? '—' },
    { key: 'status', header: 'Status', render: (r) => <Badge status={r.status} /> },
    { key: 'createdAt', header: 'Date', render: (r) => formatDateTime(r.createdAt) },
  ];

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-800">Calls</h2>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-gray-300 px-3 py-2 text-sm"
        >
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value || 'all'} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select
          value={callType}
          onChange={(e) => setCallType(e.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 text-sm"
        >
          {CALL_TYPE_OPTIONS.map((o) => (
            <option key={o.value || 'all'} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-400">Call-type filter applies to the current page only.</p>
      </div>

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
            rows={filteredRows}
            emptyText={callType ? 'No calls of this type on this page.' : 'No calls found.'}
          />
          <Pagination
            page={data.pagination?.page || 1}
            totalPages={data.pagination?.totalPages || 1}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
