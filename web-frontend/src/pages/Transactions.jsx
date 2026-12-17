import { useEffect, useState } from 'react';
import Table from '../components/Table';
import Badge from '../components/Badge';
import Pagination from '../components/Pagination';
import { getTransactions } from '../api/admin';

const TABS = [
  { label: 'Coin', value: 'coin' },
  { label: 'Earning', value: 'earning' },
];

function formatDateTime(v) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

const coinColumns = [
  { key: 'user', header: 'User', render: (r) => (r.user ? r.user.name : '—') },
  { key: 'amountPaid', header: 'Amount Paid (₹)', render: (r) => r.amountPaid ?? '—' },
  { key: 'coins', header: 'Coins', render: (r) => r.coins ?? '—' },
  { key: 'packageName', header: 'Package', render: (r) => r.packageName || '—' },
  { key: 'paymentStatus', header: 'Payment Status', render: (r) => <Badge status={r.paymentStatus} /> },
  { key: 'createdAt', header: 'Date', render: (r) => formatDateTime(r.createdAt) },
];

const earningColumns = [
  { key: 'user', header: 'User', render: (r) => (r.user ? r.user.name : '—') },
  { key: 'type', header: 'Type', render: (r) => r.type || '—' },
  { key: 'amount', header: 'Amount', render: (r) => r.amount ?? '—' },
  { key: 'balanceAfter', header: 'Balance After', render: (r) => r.balanceAfter ?? '—' },
  { key: 'note', header: 'Note', render: (r) => r.note || '—' },
  { key: 'createdAt', header: 'Date', render: (r) => formatDateTime(r.createdAt) },
];

export default function Transactions() {
  const [type, setType] = useState('coin');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ rows: [], pagination: { page: 1, totalPages: 1 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getTransactions({ type, page, limit: 20 })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            (err && err.response && err.response.data && err.response.data.message) ||
              'Failed to load transactions.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [type, page]);

  const columns = type === 'coin' ? coinColumns : earningColumns;

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-800">Transactions</h2>

      <div className="flex gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => {
              setType(tab.value);
              setPage(1);
            }}
            className={`rounded-md border px-4 py-1.5 text-sm ${
              type === tab.value
                ? 'border-accent bg-accent text-white'
                : 'border-gray-200 hover:bg-gray-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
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
            rows={data.rows}
            emptyText={type === 'coin' ? 'No coin transactions found.' : 'No earning transactions found.'}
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
