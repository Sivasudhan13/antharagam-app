import { useEffect, useState } from 'react';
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
  Legend,
} from 'recharts';
import StatCard from '../components/StatCard';
import Table from '../components/Table';
import { getCallAnalytics } from '../api/admin';

function fmtDuration(seconds) {
  const s = Math.round(seconds || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${sec}s`;
}

function buildDailyChartData(dailyCalls) {
  const map = {};
  (dailyCalls || []).forEach(({ _id, count }) => {
    const { date, type } = _id;
    if (!map[date]) map[date] = { date, audio: 0, video: 0 };
    if (type === 'audio') map[date].audio = count;
    else if (type === 'video') map[date].video = count;
  });
  return Object.values(map).sort((a, b) => a.date.localeCompare(b.date)).map((d) => ({
    ...d,
    dateShort: d.date.slice(5), // MM-DD
  }));
}

const topEarnersColumns = [
  { key: 'name', header: 'Name', render: (r) => r.name || '—' },
  { key: 'phone', header: 'Phone', render: (r) => r.phone || '—' },
  { key: 'callCount', header: 'Calls', render: (r) => r.callCount ?? 0 },
  { key: 'totalEarned', header: 'Earned (₹)', render: (r) => `₹${(r.totalEarned || 0).toFixed(2)}` },
];

const PERIODS = [7, 30, 90];

export default function Analytics() {
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [data, setData] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErr('');
    getCallAnalytics({ days })
      .then((d) => { if (active) { setData(d); setLoading(false); } })
      .catch((e) => {
        if (!active) return;
        setErr((e && e.response && e.response.data && e.response.data.message) || 'Failed to load analytics.');
        setLoading(false);
      });
    return () => { active = false; };
  }, [days]);

  const stat = (type, field, fallback = 0) => {
    if (!data) return fallback;
    const row = (data.callStats || []).find((r) => r._id === type);
    return row ? (row[field] ?? fallback) : fallback;
  };

  const totalSeconds = (data ? data.callStats || [] : []).reduce((s, r) => s + (r.totalSeconds || 0), 0);
  const dailyChartData = buildDailyChartData(data ? data.dailyCalls : []);

  const revenueBarData = data ? [
    { label: 'Platform Revenue', value: data.revenue.totalRevenue },
    { label: 'Female Earnings', value: data.totalFemaleEarned },
    { label: 'Profit', value: data.platformProfit },
  ] : [];

  const audioEarnings = (data ? data.earningsResult || [] : []).find((r) => r._id === 'audio');
  const videoEarnings = (data ? data.earningsResult || [] : []).find((r) => r._id === 'video');

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
      </div>
    );
  }

  if (err) {
    return <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">{err}</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header + period selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-gray-800">Call &amp; Earnings Analytics</h2>
        <div className="flex gap-2">
          {PERIODS.map((p) => (
            <button
              key={p}
              onClick={() => setDays(p)}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
                days === p ? 'bg-accent text-white' : 'border border-accent text-accent hover:bg-purple-50'
              }`}
            >
              {p}d
            </button>
          ))}
        </div>
      </div>

      {/* Row 1 — 4 stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Audio Calls" value={stat('audio', 'count')} icon="🎙" />
        <StatCard title="Total Video Calls" value={stat('video', 'count')} icon="📹" />
        <StatCard title="Total Agora Time" value={fmtDuration(totalSeconds)} icon="⏱" />
        <StatCard title="Platform Profit" value={`₹${((data && data.platformProfit) || 0).toFixed(2)}`} icon="💰" />
      </div>

      {/* Row 2 — 4 stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Female Total Earned" value={`₹${((data && data.totalFemaleEarned) || 0).toFixed(2)}`} icon="👩" />
        <StatCard title="Coins Spent by Males" value={(data && data.revenue && data.revenue.totalCoins) || 0} icon="🧑" />
        <StatCard title="Audio Avg Duration" value={fmtDuration(stat('audio', 'avgSeconds'))} icon="🎙" />
        <StatCard title="Video Avg Duration" value={fmtDuration(stat('video', 'avgSeconds'))} icon="📹" />
      </div>

      {/* Row 3 — two charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-700">Daily Calls (Audio vs Video)</h3>
          <p className="mb-3 text-xs text-gray-400">Last {days} days</p>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={dailyChartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="dateShort" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="audio" stroke="#9333EA" name="Audio" dot={false} />
              <Line type="monotone" dataKey="video" stroke="#4F46E5" name="Video" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-700">Revenue vs Female Earnings</h3>
          <p className="mb-3 text-xs text-gray-400">Period total</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={revenueBarData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" />
              <YAxis />
              <Tooltip formatter={(v) => `₹${Number(v).toFixed(2)}`} />
              <Bar dataKey="value" fill="#9333EA" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Row 4 — Top 5 earners */}
      <div>
        <h3 className="mb-3 text-sm font-semibold text-gray-700">Top 5 Female Earners</h3>
        <Table columns={topEarnersColumns} rows={(data && data.topEarners) || []} emptyText="No earnings data." />
      </div>

      {/* Row 5 — Call type breakdown cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {['audio', 'video'].map((type) => {
          const cs = (data ? data.callStats || [] : []).find((r) => r._id === type);
          const es = type === 'audio' ? audioEarnings : videoEarnings;
          const icon = type === 'audio' ? '🎙' : '📹';
          const label = type === 'audio' ? 'Audio' : 'Video';
          return (
            <div key={type} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-semibold text-gray-700">{icon} {label} Call Breakdown</h3>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-gray-500">Total Calls</dt><dd className="font-semibold">{(cs && cs.count) || 0}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-500">Total Minutes</dt><dd className="font-semibold">{Math.round(((cs && cs.totalSeconds) || 0) / 60)}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-500">Coins Spent</dt><dd className="font-semibold">{(cs && cs.totalCoins) || 0}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-500">Avg Duration</dt><dd className="font-semibold">{fmtDuration((cs && cs.avgSeconds) || 0)}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-500">Female Earned</dt><dd className="font-semibold">₹{((es && es.totalEarned) || 0).toFixed(2)}</dd></div>
              </dl>
            </div>
          );
        })}
      </div>
    </div>
  );
}
