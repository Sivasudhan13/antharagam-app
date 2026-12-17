import { useEffect, useState } from 'react';
import {
  getGiftTypes,
  createGiftType,
  updateGiftType,
  deleteGiftType,
  getGiftAnalytics,
} from '../api/admin';

const EMPTY_FORM = {
  name: '',
  emoji: '🎁',
  coinCost: 1,
  earnValue: 0,
  sortOrder: 0,
  isActive: true,
};

function GiftModal({ gift, onClose, onSave }) {
  const [form, setForm] = useState(
    gift
      ? {
          name: gift.name || '',
          emoji: gift.emoji || '🎁',
          coinCost: gift.coinCost ?? 1,
          earnValue: gift.earnValue ?? 0,
          sortOrder: gift.sortOrder ?? 0,
          isActive: gift.isActive ?? true,
        }
      : { ...EMPTY_FORM }
  );
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  function handleChange(e) {
    const { name, value, type, checked } = e.target;
    setForm(f => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      const payload = {
        ...form,
        coinCost: Number(form.coinCost),
        earnValue: Number(form.earnValue),
        sortOrder: Number(form.sortOrder),
      };
      await onSave(gift?._id || null, payload);
      onClose();
    } catch (e2) {
      setErr(e2.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h3 className="text-base font-semibold text-gray-800">{gift ? 'Edit Gift Type' : 'Add Gift Type'}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {err && <p className="rounded bg-red-50 p-2 text-sm text-red-600">{err}</p>}

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Name *</label>
            <input name="name" value={form.name} onChange={handleChange} required
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Emoji</label>
            <input name="emoji" value={form.emoji} onChange={handleChange}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Coin Cost *</label>
              <input type="number" name="coinCost" value={form.coinCost} onChange={handleChange} min={1} required
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Earn Value *</label>
              <input type="number" name="earnValue" value={form.earnValue} onChange={handleChange} min={0} required
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Sort Order</label>
              <input type="number" name="sortOrder" value={form.sortOrder} onChange={handleChange}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input type="checkbox" id="giftIsActive" name="isActive" checked={form.isActive} onChange={handleChange}
              className="h-4 w-4 rounded border-gray-300 text-purple-600" />
            <label htmlFor="giftIsActive" className="text-sm font-medium text-gray-700">Active</label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="rounded-md bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700 disabled:opacity-50">
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function GiftManagement() {
  const [gifts, setGifts] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // null | 'create' | gift object
  const [err, setErr] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [g, a] = await Promise.all([getGiftTypes(), getGiftAnalytics()]);
      setGifts(g || []);
      setAnalytics(a);
    } catch (e) {
      setErr(e.response?.data?.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleSave(id, payload) {
    if (id) {
      await updateGiftType(id, payload);
    } else {
      await createGiftType(payload);
    }
    await load();
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this gift type?')) return;
    await deleteGiftType(id);
    await load();
  }

  return (
    <div className="space-y-8">
      <h2 className="text-xl font-semibold text-gray-800">Gift Management</h2>

      {err && <p className="rounded bg-red-50 p-3 text-sm text-red-600">{err}</p>}

      {/* Analytics cards */}
      {analytics && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-gray-400">Total Gifts Sent</p>
            <p className="mt-1 text-3xl font-bold text-purple-700">{analytics.totalSent ?? 0}</p>
          </div>
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-gray-400">Total Coins Spent</p>
            <p className="mt-1 text-3xl font-bold text-purple-700">{analytics.totalCoins ?? 0}</p>
          </div>
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-gray-400">Total Earned from Gifts</p>
            <p className="mt-1 text-3xl font-bold text-purple-700">{analytics.totalEarned ?? 0}</p>
          </div>
        </div>
      )}

      {/* Gift Types table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-gray-700">Gift Types</h3>
          <button onClick={() => setModal('create')}
            className="rounded-md bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700">
            + Add Gift Type
          </button>
        </div>

        {loading ? (
          <div className="flex h-32 items-center justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-4 border-purple-600 border-t-transparent" />
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-gray-100 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  {['Name','Emoji','Coin Cost','Earn Value','Active','Sort Order','',''].map((h, i) => (
                    <th key={i} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {gifts.length === 0 && (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">No gift types found.</td></tr>
                )}
                {gifts.map(g => (
                  <tr key={g._id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-800">{g.name}</td>
                    <td className="px-4 py-3 text-lg">{g.emoji}</td>
                    <td className="px-4 py-3 text-gray-600">{g.coinCost}</td>
                    <td className="px-4 py-3 text-gray-600">{g.earnValue}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${g.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                        {g.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{g.sortOrder}</td>
                    <td className="px-4 py-3">
                      <button onClick={() => setModal(g)}
                        className="rounded bg-purple-100 px-2 py-1 text-xs font-medium text-purple-700 hover:bg-purple-200">
                        Edit
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => handleDelete(g._id)}
                        className="rounded bg-red-100 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-200">
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal && (
        <GiftModal
          gift={modal === 'create' ? null : modal}
          onClose={() => setModal(null)}
          onSave={handleSave}
        />
      )}
    </div>
  );
}
