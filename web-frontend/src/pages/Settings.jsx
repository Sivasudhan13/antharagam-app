import { useEffect, useState } from 'react';
import {
  getSettings, updateSettings,
  getCoinPackages, createCoinPackage, updateCoinPackage, deleteCoinPackage,
  getOfferCards, createOfferCard, updateOfferCard, deleteOfferCard,
} from '../api/admin';

/* ── tiny helpers ──────────────────────────────────────────────────────── */
function Modal({ open, onClose, title, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-gray-800">{title}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium text-gray-600">{label}</label>
      {children}
    </div>
  );
}

const inputCls = 'border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400';

/* ═══════════════════════════════════════════════════════════════════════════
   SECTION 1 — Call Rates
══════════════════════════════════════════════════════════════════════════ */
function CallRatesSection() {
  const [form, setForm]       = useState(null);
  const [saving, setSaving]   = useState(false);
  const [msg, setMsg]         = useState(null); // { type: 'success'|'error', text }

  useEffect(() => {
    getSettings().then(s => {
      setForm({
        audioCoinRate:      s.audioCoinRate,
        videoCoinRate:      s.videoCoinRate,
        audioEarnRate:      s.audioEarnRate,
        videoEarnRate:      s.videoEarnRate,
        minWithdrawal:      s.minWithdrawal,
        tdsRateDisplay:     Math.round(s.tdsRate * 100 * 100) / 100, // 0.10 → 10
        platformCommission: s.platformCommission,
        minCallBillSeconds: s.minCallBillSeconds,
      });
    }).catch(() => setMsg({ type: 'error', text: 'Failed to load settings.' }));
  }, []);

  const handleChange = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  const handleSave = async () => {
    setSaving(true);
    setMsg(null);
    try {
      await updateSettings({
        audioCoinRate:      Number(form.audioCoinRate),
        videoCoinRate:      Number(form.videoCoinRate),
        audioEarnRate:      Number(form.audioEarnRate),
        videoEarnRate:      Number(form.videoEarnRate),
        minWithdrawal:      Number(form.minWithdrawal),
        tdsRate:            Number(form.tdsRateDisplay) / 100,
        platformCommission: Number(form.platformCommission),
        minCallBillSeconds: Number(form.minCallBillSeconds),
      });
      setMsg({ type: 'success', text: 'Settings saved successfully.' });
    } catch {
      setMsg({ type: 'error', text: 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  if (!form) return <p className="text-sm text-gray-500">Loading…</p>;

  return (
    <div className="bg-white rounded-xl shadow-sm p-6">
      <h3 className="text-sm font-semibold text-gray-700 mb-4">Call Rates &amp; Platform Fees</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Audio Coin Rate (coins/min)">
          <input name="audioCoinRate" type="number" min="1" value={form.audioCoinRate} onChange={handleChange} className={inputCls} />
        </Field>
        <Field label="Video Coin Rate (coins/min)">
          <input name="videoCoinRate" type="number" min="1" value={form.videoCoinRate} onChange={handleChange} className={inputCls} />
        </Field>
        <Field label="Audio Earn Rate (₹/min)">
          <input name="audioEarnRate" type="number" min="0" value={form.audioEarnRate} onChange={handleChange} className={inputCls} />
        </Field>
        <Field label="Video Earn Rate (₹/min)">
          <input name="videoEarnRate" type="number" min="0" value={form.videoEarnRate} onChange={handleChange} className={inputCls} />
        </Field>
        <Field label="Min Withdrawal (₹)">
          <input name="minWithdrawal" type="number" min="0" value={form.minWithdrawal} onChange={handleChange} className={inputCls} />
        </Field>
        <Field label="TDS Rate (%)">
          <input name="tdsRateDisplay" type="number" min="0" max="100" step="0.01" value={form.tdsRateDisplay} onChange={handleChange} className={inputCls} />
        </Field>
        <Field label="Platform Commission (%)">
          <input name="platformCommission" type="number" min="0" max="100" value={form.platformCommission} onChange={handleChange} className={inputCls} />
        </Field>
        <Field label="Min Billing Seconds (free if call shorter)">
          <input name="minCallBillSeconds" type="number" min="0" max="300" value={form.minCallBillSeconds} onChange={handleChange} className={inputCls} />
        </Field>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button onClick={handleSave} disabled={saving}
          className="bg-purple-700 text-white hover:bg-purple-800 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50">
          {saving ? 'Saving…' : 'Save Settings'}
        </button>
        {msg && (
          <span className={`text-sm ${msg.type === 'success' ? 'text-green-600' : 'text-red-500'}`}>{msg.text}</span>
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   SECTION 2 — Coin Packages
══════════════════════════════════════════════════════════════════════════ */
const BADGE_OPTIONS = ['', 'POPULAR', 'RECOMMENDED', 'NEW'];
const EMPTY_PKG = { packageId: '', name: '', coins: '', bonus: 0, priceRupees: '', badge: '', sortOrder: 0, isActive: true };

function CoinPackagesSection() {
  const [packages, setPackages] = useState([]);
  const [modal, setModal]       = useState(null); // null | { mode: 'add'|'edit', data }
  const [form, setForm]         = useState(EMPTY_PKG);
  const [saving, setSaving]     = useState(false);
  const [err, setErr]           = useState('');

  const load = () => getCoinPackages().then(setPackages).catch(() => {});
  useEffect(() => { load(); }, []);

  const openAdd  = ()    => { setForm(EMPTY_PKG); setErr(''); setModal({ mode: 'add' }); };
  const openEdit = pkg   => { setForm({ ...pkg, packageId: pkg.packageId }); setErr(''); setModal({ mode: 'edit', id: pkg._id }); };
  const closeModal = ()  => setModal(null);

  const handleField = e => {
    const { name, value, type, checked } = e.target;
    setForm(f => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSave = async () => {
    setSaving(true);
    setErr('');
    try {
      const payload = {
        ...form,
        coins:       Number(form.coins),
        bonus:       Number(form.bonus),
        priceRupees: Number(form.priceRupees),
        sortOrder:   Number(form.sortOrder),
      };
      if (modal.mode === 'add') {
        await createCoinPackage(payload);
      } else {
        await updateCoinPackage(modal.id, payload);
      }
      await load();
      closeModal();
    } catch (e) {
      setErr(e?.response?.data?.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (pkg) => {
    await updateCoinPackage(pkg._id, { isActive: !pkg.isActive }).catch(() => {});
    load();
  };

  const handleDelete = async (pkg) => {
    if (!window.confirm(`Delete package "${pkg.name}"?`)) return;
    await deleteCoinPackage(pkg._id).catch(() => {});
    load();
  };

  return (
    <div className="bg-white rounded-xl shadow-sm p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-700">Coin Packages</h3>
        <button onClick={openAdd} className="bg-purple-700 text-white hover:bg-purple-800 rounded-lg px-4 py-2 text-sm font-medium">
          + Add Package
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-gray-700">
          <thead>
            <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
              <th className="py-2 pr-4">Package ID</th>
              <th className="py-2 pr-4">Name</th>
              <th className="py-2 pr-4">Coins</th>
              <th className="py-2 pr-4">Bonus</th>
              <th className="py-2 pr-4">Price (₹)</th>
              <th className="py-2 pr-4">Badge</th>
              <th className="py-2 pr-4">Active</th>
              <th className="py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {packages.map(pkg => (
              <tr key={pkg._id} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="py-2 pr-4 font-mono text-xs">{pkg.packageId}</td>
                <td className="py-2 pr-4">{pkg.name}</td>
                <td className="py-2 pr-4">{pkg.coins}</td>
                <td className="py-2 pr-4">{pkg.bonus}</td>
                <td className="py-2 pr-4">₹{pkg.priceRupees}</td>
                <td className="py-2 pr-4">
                  {pkg.badge ? (
                    <span className="bg-purple-100 text-purple-700 text-xs rounded px-2 py-0.5">{pkg.badge}</span>
                  ) : '—'}
                </td>
                <td className="py-2 pr-4">
                  <button onClick={() => handleToggle(pkg)}
                    className={`w-10 h-5 rounded-full transition-colors ${pkg.isActive ? 'bg-green-500' : 'bg-gray-300'}`}>
                    <span className={`block w-4 h-4 bg-white rounded-full shadow transition-transform mx-0.5 ${pkg.isActive ? 'translate-x-5' : ''}`} />
                  </button>
                </td>
                <td className="py-2 flex gap-2">
                  <button onClick={() => openEdit(pkg)} className="text-purple-600 hover:text-purple-800" title="Edit">✏️</button>
                  <button onClick={() => handleDelete(pkg)} className="text-red-500 hover:text-red-700" title="Delete">🗑️</button>
                </td>
              </tr>
            ))}
            {packages.length === 0 && (
              <tr><td colSpan={8} className="py-6 text-center text-gray-400 text-xs">No packages yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal open={!!modal} onClose={closeModal} title={modal?.mode === 'add' ? 'Add Package' : 'Edit Package'}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Package ID (optional)">
            <input name="packageId" value={form.packageId} onChange={handleField} placeholder="auto" className={inputCls} />
          </Field>
          <Field label="Name *">
            <input name="name" value={form.name} onChange={handleField} className={inputCls} />
          </Field>
          <Field label="Coins *">
            <input name="coins" type="number" min="1" value={form.coins} onChange={handleField} className={inputCls} />
          </Field>
          <Field label="Bonus">
            <input name="bonus" type="number" min="0" value={form.bonus} onChange={handleField} className={inputCls} />
          </Field>
          <Field label="Price (₹) *">
            <input name="priceRupees" type="number" min="1" value={form.priceRupees} onChange={handleField} className={inputCls} />
          </Field>
          <Field label="Badge">
            <select name="badge" value={form.badge} onChange={handleField} className={inputCls}>
              {BADGE_OPTIONS.map(b => <option key={b} value={b}>{b || '(none)'}</option>)}
            </select>
          </Field>
          <Field label="Sort Order">
            <input name="sortOrder" type="number" value={form.sortOrder} onChange={handleField} className={inputCls} />
          </Field>
          <Field label="Active">
            <div className="flex items-center gap-2 mt-1">
              <input name="isActive" type="checkbox" checked={form.isActive} onChange={handleField} className="w-4 h-4 accent-purple-700" />
              <span className="text-sm text-gray-600">Visible to users</span>
            </div>
          </Field>
        </div>
        {err && <p className="mt-2 text-xs text-red-500">{err}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={closeModal} className="text-sm text-gray-500 hover:text-gray-700 px-4 py-2">Cancel</button>
          <button onClick={handleSave} disabled={saving}
            className="bg-purple-700 text-white hover:bg-purple-800 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50">
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </Modal>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   SECTION 3 — Offer Cards
══════════════════════════════════════════════════════════════════════════ */
const EMPTY_OFFER = {
  title: '', description: '', badgeText: '', bgColor: '#7C3AED',
  textColor: '#FFFFFF', targetPackageId: '', sortOrder: 0, isActive: true, expiresAt: '',
};

function OfferCardsSection() {
  const [offers, setOffers]   = useState([]);
  const [modal, setModal]     = useState(null);
  const [form, setForm]       = useState(EMPTY_OFFER);
  const [saving, setSaving]   = useState(false);
  const [err, setErr]         = useState('');

  const load = () => getOfferCards().then(setOffers).catch(() => {});
  useEffect(() => { load(); }, []);

  const openAdd  = ()    => { setForm(EMPTY_OFFER); setErr(''); setModal({ mode: 'add' }); };
  const openEdit = offer => {
    const expiresAt = offer.expiresAt
      ? new Date(offer.expiresAt).toISOString().slice(0, 16)
      : '';
    setForm({ ...offer, expiresAt });
    setErr('');
    setModal({ mode: 'edit', id: offer._id });
  };
  const closeModal = () => setModal(null);

  const handleField = e => {
    const { name, value, type, checked } = e.target;
    setForm(f => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSave = async () => {
    setSaving(true);
    setErr('');
    try {
      const payload = {
        ...form,
        sortOrder: Number(form.sortOrder),
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : undefined,
      };
      if (!payload.expiresAt) delete payload.expiresAt;
      if (modal.mode === 'add') {
        await createOfferCard(payload);
      } else {
        await updateOfferCard(modal.id, payload);
      }
      await load();
      closeModal();
    } catch (e) {
      setErr(e?.response?.data?.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (offer) => {
    await updateOfferCard(offer._id, { isActive: !offer.isActive }).catch(() => {});
    load();
  };

  const handleDelete = async (offer) => {
    if (!window.confirm(`Delete offer "${offer.title}"?`)) return;
    await deleteOfferCard(offer._id).catch(() => {});
    load();
  };

  const fmtExpiry = iso => {
    if (!iso) return '—';
    try { return new Date(iso).toLocaleString(); } catch { return iso; }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-700">Offer Cards</h3>
        <button onClick={openAdd} className="bg-purple-700 text-white hover:bg-purple-800 rounded-lg px-4 py-2 text-sm font-medium">
          + Add Offer
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-gray-700">
          <thead>
            <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
              <th className="py-2 pr-4">Title</th>
              <th className="py-2 pr-4">Description</th>
              <th className="py-2 pr-4">Badge</th>
              <th className="py-2 pr-4">Bg Color</th>
              <th className="py-2 pr-4">Active</th>
              <th className="py-2 pr-4">Expires</th>
              <th className="py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {offers.map(offer => (
              <tr key={offer._id} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="py-2 pr-4 font-medium">{offer.title}</td>
                <td className="py-2 pr-4 max-w-[180px] truncate text-gray-500">{offer.description}</td>
                <td className="py-2 pr-4">{offer.badgeText || '—'}</td>
                <td className="py-2 pr-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded border border-gray-200 inline-block" style={{ backgroundColor: offer.bgColor }} />
                    <span className="text-xs font-mono">{offer.bgColor}</span>
                  </span>
                </td>
                <td className="py-2 pr-4">
                  <button onClick={() => handleToggle(offer)}
                    className={`w-10 h-5 rounded-full transition-colors ${offer.isActive ? 'bg-green-500' : 'bg-gray-300'}`}>
                    <span className={`block w-4 h-4 bg-white rounded-full shadow transition-transform mx-0.5 ${offer.isActive ? 'translate-x-5' : ''}`} />
                  </button>
                </td>
                <td className="py-2 pr-4 text-xs text-gray-500">{fmtExpiry(offer.expiresAt)}</td>
                <td className="py-2 flex gap-2">
                  <button onClick={() => openEdit(offer)} className="text-purple-600 hover:text-purple-800" title="Edit">✏️</button>
                  <button onClick={() => handleDelete(offer)} className="text-red-500 hover:text-red-700" title="Delete">🗑️</button>
                </td>
              </tr>
            ))}
            {offers.length === 0 && (
              <tr><td colSpan={7} className="py-6 text-center text-gray-400 text-xs">No offer cards yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal open={!!modal} onClose={closeModal} title={modal?.mode === 'add' ? 'Add Offer Card' : 'Edit Offer Card'}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Title *">
            <input name="title" value={form.title} onChange={handleField} className={inputCls} />
          </Field>
          <Field label="Badge Text">
            <input name="badgeText" value={form.badgeText} onChange={handleField} className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Description *">
              <textarea name="description" value={form.description} onChange={handleField} rows={2} className={inputCls + ' resize-none'} />
            </Field>
          </div>
          <Field label="Background Color">
            <div className="flex items-center gap-2">
              <input name="bgColor" type="color" value={form.bgColor} onChange={handleField} className="w-10 h-10 rounded cursor-pointer border border-gray-300" />
              <input name="bgColor" type="text" value={form.bgColor} onChange={handleField} className={inputCls + ' flex-1'} />
            </div>
          </Field>
          <Field label="Text Color">
            <div className="flex items-center gap-2">
              <input name="textColor" type="color" value={form.textColor} onChange={handleField} className="w-10 h-10 rounded cursor-pointer border border-gray-300" />
              <input name="textColor" type="text" value={form.textColor} onChange={handleField} className={inputCls + ' flex-1'} />
            </div>
          </Field>
          <Field label="Target Package ID (optional)">
            <input name="targetPackageId" value={form.targetPackageId} onChange={handleField} placeholder="e.g. pkg_120" className={inputCls} />
          </Field>
          <Field label="Sort Order">
            <input name="sortOrder" type="number" value={form.sortOrder} onChange={handleField} className={inputCls} />
          </Field>
          <Field label="Expires At (optional)">
            <input name="expiresAt" type="datetime-local" value={form.expiresAt} onChange={handleField} className={inputCls} />
          </Field>
          <Field label="Active">
            <div className="flex items-center gap-2 mt-1">
              <input name="isActive" type="checkbox" checked={form.isActive} onChange={handleField} className="w-4 h-4 accent-purple-700" />
              <span className="text-sm text-gray-600">Show to users</span>
            </div>
          </Field>
        </div>
        {err && <p className="mt-2 text-xs text-red-500">{err}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={closeModal} className="text-sm text-gray-500 hover:text-gray-700 px-4 py-2">Cancel</button>
          <button onClick={handleSave} disabled={saving}
            className="bg-purple-700 text-white hover:bg-purple-800 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50">
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </Modal>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   PAGE EXPORT
══════════════════════════════════════════════════════════════════════════ */
export default function Settings() {
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-gray-800">Settings</h2>
      <CallRatesSection />
      <CoinPackagesSection />
      <OfferCardsSection />
    </div>
  );
}
