import { useEffect, useState } from 'react';
import Table from '../components/Table';
import Badge from '../components/Badge';
import Pagination from '../components/Pagination';
import { getReports } from '../api/admin';

const REASON_LABELS = {
  inappropriate_content: 'Inappropriate',
  harassment: 'Harassment',
  fake_profile: 'Fake Profile',
  poor_quality: 'Poor Quality',
  other: 'Other',
};

const REASON_COLORS = {
  inappropriate_content: 'red',
  harassment: 'red',
  fake_profile: 'yellow',
  poor_quality: 'gray',
  other: 'gray',
};

function formatDate(v) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString();
}

export default function Reports() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ rows: [], pagination: { page: 1, totalPages: 1 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getReports({ page, limit: 20 })
      .then(res => { if (active) setData(res); })
      .catch(err => { if (active) setError(err?.response?.data?.message || 'Failed to load reports.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page]);

  const cols = [
    { header: 'Reporter',      accessor: (r) => r.user?.name || '—' },
    { header: 'Reported User', accessor: (r) => r.reportedUser?.name || '—' },
    { header: 'Reason',        accessor: (r) => <Badge color={REASON_COLORS[r.reason] || 'gray'}>{REASON_LABELS[r.reason] || r.reason}</Badge> },
    { header: 'Description',   accessor: (r) => r.description || '—' },
    { header: 'Call Type',     accessor: (r) => r.call?.callType || '—' },
    { header: 'Date',          accessor: (r) => formatDate(r.createdAt) },
  ];

  return (
    <div className="p-6">
      <h1 className="mb-6 text-xl font-semibold">User Reports</h1>
      {error && <div className="mb-4 rounded bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <Table columns={cols} rows={data.rows} loading={loading} />
      <Pagination
        page={data.pagination?.page ?? 1}
        totalPages={data.pagination?.totalPages ?? 1}
        onChange={setPage}
      />
    </div>
  );
}
