import { useState } from 'react';
import { broadcastNotification } from '../api/admin';

const TARGETS = [
  { value: 'all',    label: 'All Users 👥',         desc: 'Send to every active male and female user' },
  { value: 'male',   label: 'Male Callers 🧑',       desc: 'Send only to male (caller) accounts' },
  { value: 'female', label: 'Female Hosts 👩',       desc: 'Send only to female (host) accounts' },
];

const TEMPLATES = [
  { label: 'App Update',      title: '🆕 App Update Available',           body: 'A new version of Antharangam is out. Update now for the best experience!' },
  { label: 'Promo — Male',    title: '🎁 Special Offer for Callers!',     body: 'Top up coins today and get 20% extra coins. Limited time offer!' },
  { label: 'Promo — Female',  title: '💰 Earn More This Weekend!',        body: 'Go online this weekend and earn extra. More callers are waiting for you!' },
  { label: 'Maintenance',     title: '🔧 Scheduled Maintenance',          body: 'The app will be down for maintenance tonight 12–2 AM. Plan accordingly.' },
  { label: 'Welcome',         title: '👋 Welcome to Antharangam!',        body: 'Start your anonymous calling experience. Calls are 100% private and encrypted.' },
];

export default function Notifications() {
  const [target,  setTarget]  = useState('all');
  const [title,   setTitle]   = useState('');
  const [body,    setBody]    = useState('');
  const [loading, setLoading] = useState(false);
  const [result,  setResult]  = useState(null);   // { sent, failed, total }
  const [err,     setErr]     = useState('');

  function applyTemplate(t) {
    setTitle(t.title);
    setBody(t.body);
    setResult(null);
    setErr('');
  }

  async function handleSend() {
    if (!title.trim() || !body.trim()) { setErr('Title and message are required.'); return; }
    setErr('');
    setResult(null);
    setLoading(true);
    try {
      const data = await broadcastNotification({ title: title.trim(), body: body.trim(), target });
      setResult(data);
    } catch (e) {
      setErr((e && e.response && e.response.data && e.response.data.message) || 'Failed to send notification.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <h2 className="text-xl font-semibold text-gray-800">Push Notifications</h2>
      <p className="text-sm text-gray-500">Send push notifications to users directly from the admin panel.</p>

      {/* Target selector */}
      <div>
        <label className="mb-2 block text-sm font-semibold text-gray-700">Send to</label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {TARGETS.map(t => (
            <button
              key={t.value}
              onClick={() => { setTarget(t.value); setResult(null); }}
              className={`rounded-xl border-2 p-4 text-left transition ${
                target === t.value
                  ? 'border-purple-600 bg-purple-50'
                  : 'border-gray-200 bg-white hover:border-purple-300'
              }`}
            >
              <div className="text-sm font-semibold text-gray-800">{t.label}</div>
              <div className="mt-1 text-xs text-gray-500">{t.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Quick templates */}
      <div>
        <label className="mb-2 block text-sm font-semibold text-gray-700">Quick Templates</label>
        <div className="flex flex-wrap gap-2">
          {TEMPLATES.map(t => (
            <button
              key={t.label}
              onClick={() => applyTemplate(t)}
              className="rounded-full border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-medium text-purple-700 hover:bg-purple-100"
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Compose */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
        <div>
          <label className="mb-1 block text-sm font-semibold text-gray-700">
            Title <span className="text-red-500">*</span>
          </label>
          <input
            value={title}
            onChange={e => { setTitle(e.target.value); setResult(null); setErr(''); }}
            maxLength={100}
            placeholder="Notification title…"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-purple-500 focus:outline-none"
          />
          <div className="mt-1 text-right text-xs text-gray-400">{title.length}/100</div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-gray-700">
            Message <span className="text-red-500">*</span>
          </label>
          <textarea
            value={body}
            onChange={e => { setBody(e.target.value); setResult(null); setErr(''); }}
            maxLength={300}
            rows={4}
            placeholder="Notification message…"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-purple-500 focus:outline-none resize-none"
          />
          <div className="mt-1 text-right text-xs text-gray-400">{body.length}/300</div>
        </div>

        {err && (
          <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>
        )}

        {result && (
          <div className="rounded-md bg-green-50 border border-green-200 px-4 py-3">
            <div className="text-sm font-semibold text-green-800">✅ Broadcast sent!</div>
            <div className="mt-1 flex gap-6 text-xs text-green-700">
              <span>Total eligible: <strong>{result.total}</strong></span>
              <span>Delivered: <strong>{result.sent}</strong></span>
              {result.failed > 0 && <span className="text-orange-600">Failed: <strong>{result.failed}</strong></span>}
            </div>
          </div>
        )}

        {/* Preview */}
        {(title || body) && (
          <div>
            <div className="mb-1 text-xs font-semibold text-gray-500 uppercase tracking-wide">Preview</div>
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-purple-600 text-white text-sm">A</div>
                <div>
                  <div className="text-sm font-semibold text-gray-800">{title || 'Notification title'}</div>
                  <div className="mt-0.5 text-xs text-gray-500">{body || 'Your message here…'}</div>
                </div>
              </div>
            </div>
          </div>
        )}

        <button
          onClick={handleSend}
          disabled={loading || !title.trim() || !body.trim()}
          className="w-full rounded-xl bg-purple-600 py-3 text-sm font-bold text-white hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          {loading
            ? 'Sending…'
            : `Send to ${TARGETS.find(t => t.value === target)?.label}`}
        </button>
      </div>

      {/* Info box */}
      <div className="rounded-lg border border-blue-100 bg-blue-50 p-4 text-sm text-blue-700">
        <strong>Note:</strong> Notifications are delivered only to users who have the app installed and have granted notification permission. Users without an FCM token (registered since the last login) will not receive the push.
      </div>
    </div>
  );
}
