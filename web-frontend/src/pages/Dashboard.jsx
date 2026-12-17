import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  LineChart,
  Line,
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
import { getDashboard, getCalls, getTransactions } from '../api/admin';

// Bucket successful coin purchases by day for the last 7 calendar days.
function buildRevenueSeries(txns) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    days.push({
      key: d.toISOString().slice(0, 10),
      date: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      revenue: 0,
    });
  }
  const map = new Map(days.map((d) => [d.key, d]));
  (txns || []).forEach((t) => {
    if (!t || t.type !== 'purchase' || t.paymentStatus !== 'success') return;
    const key = new Date(t.createdAt).toISOString().slice(0, 10);
    const bucket = map.get(key);
    if (bucket) bucket.revenue += Number(t.amountPaid || 0);
  });
  return days;
}

// Count calls by callType (audio vs video).
function buildCallVolume(calls) {
  const counts = { audio: 0, video: 0 };
  (calls || []).forEach((c) => {
    const t = String((c && c.callType) || '').toLowerCase();
    if (t === 'audio') counts.audio += 1;
    else if (t === 'video') counts.video += 1;
  });
  return [
    { type: 'Audio', calls: counts.audio },
    { type: 'Video', calls: counts.video },
  ];
}

const recentColumns = [
  { key: 'caller', header: 'Caller', render: (r) => (r.caller ? r.caller.name : '—') },
  { key: 'receiver', header: 'Receiver', render: (r) => (r.receiver ? r.receiver.name : '—') },
  { key: 'callType', header: 'Type', render: (r) => r.callType || '—' },
  { key: 'durationSeconds', header: 'Duration', render: (r) => `${r.durationSeconds || 0}s` },
  { key: 'coinsDeducted', header: 'Coins', render: (r) => (r.coinsDeducted ?? '—') },
  { key: 'status', header: 'Status', render: (r) => <Badge status={r.status} /> },
];

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [callVolume, setCallVolume] = useState([]);
  const [revenueSeries, setRevenueSeries] = useState([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      getDashboard(),
      getCalls({ page: 1, limit: 10 }),
      getCalls({ page: 1, limit: 100 }),
      getTransactions({ type: 'coin', page: 1, limit: 100 }),
    ])
      .then(([dash, recentRes, volumeRes, txnRes]) => {
        if (!active) return;
        setStats(dash);
        setRecent(recentRes.rows || []);
        setCallVolume(buildCallVolume(volumeRes.rows || []));
        setRevenueSeries(buildRevenueSeries(txnRes.rows || []));
      })
      .catch((err) => {
        if (!active) return;
        setError(
          (err && err.response && err.response.data && err.response.data.message) ||
            'Failed to load dashboard data.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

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

  const s = stats || {};

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-gray-800">Dashboard</h2>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Users" value={s.totalUsers ?? 0} icon="👥" />
        <StatCard title="Active Male Callers" value={s.activeMale ?? 0} icon="🧑" />
        <StatCard title="Active Female Hosts" value={s.activeFemale ?? 0} icon="👩" />
        <StatCard title="Total Calls" value={s.totalCalls ?? 0} icon="📞" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Revenue" value={`₹${s.totalRevenue ?? 0}`} icon="💰" />
        <StatCard title="Pending Verifications" value={s.pendingVerifications ?? 0} icon="✅" />
        <StatCard title="Pending Withdrawals" value={s.pendingWithdrawals ?? 0} icon="💸" />
        <StatCard title="Open Feedbacks" value={s.openFeedbacks ?? 0} icon="💬" />
        <StatCard title="Gifts Sent" value={s.totalGiftsSent ?? 0} icon="🎁" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-700">Revenue (last 7 days)</h3>
          <p className="mb-3 text-xs text-gray-400">Based on recent transactions</p>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={revenueSeries}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Line type="monotone" dataKey="revenue" stroke="#6B21A8" dot />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-700">Call Volume</h3>
          <p className="mb-3 text-xs text-gray-400">Based on recent 100 calls</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={callVolume}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="type" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="calls" fill="#9333EA" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div>
        <h3 className="mb-3 text-sm font-semibold text-gray-700">Recent Activity</h3>
        <Table columns={recentColumns} rows={recent} emptyText="No recent calls." />
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          to="/verifications"
          className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accentLight"
        >
          Review Verifications
        </Link>
        <Link
          to="/withdrawals"
          className="rounded-md border border-accent px-4 py-2 text-sm font-medium text-accent hover:bg-purple-50"
        >
          Review Withdrawals
        </Link>
        <Link
          to="/analytics"
          className="rounded-md bg-purple-100 px-4 py-2 text-sm font-medium text-accent hover:bg-purple-200"
        >
          View Analytics →
        </Link>
      </div>
    </div>
  );
}
