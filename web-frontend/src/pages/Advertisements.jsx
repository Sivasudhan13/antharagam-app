/**
 * InstructionVideos admin page (file: Advertisements.jsx — kept for router compat)
 *
 * Admin can:
 *  - Upload a new instruction video (MP4/WebM/MOV file, up to 500 MB)
 *  - Edit metadata (title, description, targeting, scheduling, active flag)
 *  - Replace the video file (keeps analytics)
 *  - Delete a video (removes S3 object)
 *  - View analytics tab (impressions, starts, completions, clicks, dismissals)
 */
import { useEffect, useRef, useState } from 'react';
import {
  getInstructionVideos,
  uploadInstructionVideo,
  updateInstructionVideo,
  replaceInstructionVideoFile,
  deleteInstructionVideo,
} from '../api/admin';

// ── helpers ───────────────────────────────────────────────────────────────────
function fmtBytes(b) {
  if (!b) return '—';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

const EMPTY_META = {
  title: '',
  description: '',
  thumbnailUrl: '',
  targetAudience: 'all',
  priority: 0,
  displayFrequencyMinutes: 30,
  maxViewsPerUser: 5,
  startDate: '',
  expiryDate: '',
  isActive: true,
};

// ── Upload modal ──────────────────────────────────────────────────────────────
function UploadModal({ onClose, onUploaded }) {
  const [meta, setMeta]           = useState({ ...EMPTY_META });
  const [file, setFile]           = useState(null);
  const [preview, setPreview]     = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress]   = useState(0);
  const [err, setErr]             = useState('');
  const fileRef = useRef();

  function handleMeta(e) {
    const { name, value, type, checked } = e.target;
    setMeta(m => ({ ...m, [name]: type === 'checkbox' ? checked : value }));
  }

  function handleFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setErr('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!file) { setErr('Please select a video file.'); return; }
    if (!meta.title.trim()) { setErr('Title is required.'); return; }
    setUploading(true);
    setErr('');
    try {
      const fd = new FormData();
      fd.append('video', file);
      Object.entries(meta).forEach(([k, v]) => fd.append(k, v));
      const result = await uploadInstructionVideo(fd, (pct) => setProgress(pct));
      onUploaded(result);
      onClose();
    } catch (e2) {
      setErr(e2.response?.data?.message || e2.message || 'Upload failed');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white shadow-xl overflow-y-auto max-h-[92vh]">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h3 className="text-base font-semibold text-gray-800">Upload Instruction Video</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {err && <p className="rounded bg-red-50 p-2 text-sm text-red-600">{err}</p>}

          {/* File picker */}
          <div
            onClick={() => fileRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-purple-300 bg-purple-50 p-6 hover:border-purple-500 transition"
          >
            {preview ? (
              <video src={preview} className="max-h-40 rounded-lg" controls />
            ) : (
              <>
                <span className="text-4xl mb-2">🎬</span>
                <p className="text-sm font-medium text-purple-700">Click to select video</p>
                <p className="text-xs text-gray-400 mt-1">MP4, WebM, MOV — up to 500 MB</p>
              </>
            )}
            {file && (
              <p className="mt-2 text-xs text-gray-500">{file.name} ({fmtBytes(file.size)})</p>
            )}
            <input ref={fileRef} type="file" accept="video/mp4,video/webm,video/quicktime,video/x-msvideo"
              className="hidden" onChange={handleFile} />
          </div>

          {/* Title */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Title *</label>
            <input name="title" value={meta.title} onChange={handleMeta} required
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
          </div>

          {/* Description */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Description</label>
            <textarea name="description" value={meta.description} onChange={handleMeta} rows={2}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
          </div>

          {/* Thumbnail URL */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Thumbnail URL (optional)</label>
            <input name="thumbnailUrl" value={meta.thumbnailUrl} onChange={handleMeta}
              placeholder="https://..."
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
          </div>

          {/* Target audience */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Target Audience</label>
            <select name="targetAudience" value={meta.targetAudience} onChange={handleMeta}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400">
              <option value="all">All Users</option>
              <option value="male">Male Callers</option>
              <option value="female">Female Hosts</option>
            </select>
          </div>

          {/* Priority / Freq / Max Views */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Priority</label>
              <input type="number" name="priority" value={meta.priority} onChange={handleMeta}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Freq (min)</label>
              <input type="number" name="displayFrequencyMinutes" value={meta.displayFrequencyMinutes} onChange={handleMeta}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Max Views</label>
              <input type="number" name="maxViewsPerUser" value={meta.maxViewsPerUser} onChange={handleMeta}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Start Date</label>
              <input type="date" name="startDate" value={meta.startDate} onChange={handleMeta}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Expiry Date</label>
              <input type="date" name="expiryDate" value={meta.expiryDate} onChange={handleMeta}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
          </div>

          {/* Active */}
          <div className="flex items-center gap-2">
            <input type="checkbox" id="isActive" name="isActive" checked={meta.isActive} onChange={handleMeta}
              className="h-4 w-4 rounded border-gray-300 text-purple-600" />
            <label htmlFor="isActive" className="text-sm font-medium text-gray-700">Active (show to users)</label>
          </div>

          {/* Upload progress */}
          {uploading && progress > 0 && (
            <div className="w-full rounded-full bg-gray-200 h-2">
              <div className="rounded-full bg-purple-600 h-2 transition-all" style={{ width: `${progress}%` }} />
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">
              Cancel
            </button>
            <button type="submit" disabled={uploading}
              className="rounded-md bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700 disabled:opacity-50">
              {uploading ? `Uploading ${progress}%…` : '⬆ Upload Video'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Edit metadata modal ───────────────────────────────────────────────────────
function EditModal({ video, onClose, onSaved }) {
  const [form, setForm] = useState({
    title:                   video.title || '',
    description:             video.description || '',
    thumbnailUrl:            video.thumbnailUrl || '',
    targetAudience:          video.targetAudience || 'all',
    priority:                video.priority ?? 0,
    displayFrequencyMinutes: video.displayFrequencyMinutes ?? 30,
    maxViewsPerUser:         video.maxViewsPerUser ?? 5,
    startDate:               video.startDate ? video.startDate.slice(0, 10) : '',
    expiryDate:              video.expiryDate ? video.expiryDate.slice(0, 10) : '',
    isActive:                video.isActive ?? true,
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr]       = useState('');
  const [replaceFile, setReplaceFile] = useState(null);
  const [replacing, setReplacing]     = useState(false);
  const replaceRef = useRef();

  function handleChange(e) {
    const { name, value, type, checked } = e.target;
    setForm(f => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
  }

  async function handleSaveMeta(e) {
    e.preventDefault();
    setSaving(true); setErr('');
    try {
      const payload = {
        ...form,
        priority: Number(form.priority),
        displayFrequencyMinutes: Number(form.displayFrequencyMinutes),
        maxViewsPerUser: Number(form.maxViewsPerUser),
        startDate: form.startDate || null,
        expiryDate: form.expiryDate || null,
      };
      const updated = await updateInstructionVideo(video._id, payload);
      onSaved(updated);
      onClose();
    } catch (e2) {
      setErr(e2.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleReplaceFile() {
    if (!replaceFile) return;
    setReplacing(true); setErr('');
    try {
      const fd = new FormData();
      fd.append('video', replaceFile);
      const updated = await replaceInstructionVideoFile(video._id, fd);
      onSaved(updated);
      onClose();
    } catch (e2) {
      setErr(e2.response?.data?.message || 'Replace failed');
    } finally {
      setReplacing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white shadow-xl overflow-y-auto max-h-[92vh]">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h3 className="text-base font-semibold text-gray-800">Edit Instruction Video</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
        </div>
        <div className="p-5 space-y-5">
          {err && <p className="rounded bg-red-50 p-2 text-sm text-red-600">{err}</p>}

          {/* Current video preview */}
          {video.videoUrl && (
            <div className="rounded-lg overflow-hidden border border-gray-200">
              <video src={video.videoUrl} className="w-full max-h-40" controls />
              <p className="px-3 py-1 text-xs text-gray-400 bg-gray-50">{fmtBytes(video.videoSizeBytes)}</p>
            </div>
          )}

          {/* Replace file */}
          <div className="rounded-lg border border-dashed border-orange-300 bg-orange-50 p-3">
            <p className="text-xs font-medium text-orange-700 mb-2">Replace video file (keeps all analytics)</p>
            <div className="flex items-center gap-3">
              <input ref={replaceRef} type="file" accept="video/mp4,video/webm,video/quicktime"
                className="hidden" onChange={e => setReplaceFile(e.target.files?.[0] || null)} />
              <button type="button" onClick={() => replaceRef.current?.click()}
                className="rounded bg-orange-100 px-3 py-1 text-xs font-medium text-orange-700 hover:bg-orange-200">
                {replaceFile ? replaceFile.name : 'Choose File'}
              </button>
              {replaceFile && (
                <button type="button" onClick={handleReplaceFile} disabled={replacing}
                  className="rounded bg-orange-500 px-3 py-1 text-xs font-medium text-white hover:bg-orange-600 disabled:opacity-50">
                  {replacing ? 'Replacing…' : '⬆ Replace'}
                </button>
              )}
            </div>
          </div>

          {/* Metadata form */}
          <form onSubmit={handleSaveMeta} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Title *</label>
              <input name="title" value={form.title} onChange={handleChange} required
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Description</label>
              <textarea name="description" value={form.description} onChange={handleChange} rows={2}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Thumbnail URL</label>
              <input name="thumbnailUrl" value={form.thumbnailUrl} onChange={handleChange}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Target Audience</label>
              <select name="targetAudience" value={form.targetAudience} onChange={handleChange}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400">
                <option value="all">All Users</option>
                <option value="male">Male Callers</option>
                <option value="female">Female Hosts</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Priority</label>
                <input type="number" name="priority" value={form.priority} onChange={handleChange}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Freq (min)</label>
                <input type="number" name="displayFrequencyMinutes" value={form.displayFrequencyMinutes} onChange={handleChange}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Max Views</label>
                <input type="number" name="maxViewsPerUser" value={form.maxViewsPerUser} onChange={handleChange}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Start Date</label>
                <input type="date" name="startDate" value={form.startDate} onChange={handleChange}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Expiry Date</label>
                <input type="date" name="expiryDate" value={form.expiryDate} onChange={handleChange}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="editIsActive" name="isActive" checked={form.isActive} onChange={handleChange}
                className="h-4 w-4 rounded border-gray-300 text-purple-600" />
              <label htmlFor="editIsActive" className="text-sm font-medium text-gray-700">Active</label>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={onClose}
                className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">
                Cancel
              </button>
              <button type="submit" disabled={saving}
                className="rounded-md bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700 disabled:opacity-50">
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function Advertisements() {
  const [videos,  setVideos]  = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab,     setTab]     = useState('list');
  const [filter,  setFilter]  = useState('all');
  const [modal,   setModal]   = useState(null); // null | 'upload' | video-object
  const [err,     setErr]     = useState('');

  async function load() {
    setLoading(true);
    try {
      const data = await getInstructionVideos();
      setVideos(data || []);
    } catch (e) {
      setErr(e.response?.data?.message || 'Failed to load instruction videos');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  function handleUploaded(newVideo) {
    setVideos(prev => [newVideo, ...prev]);
  }

  function handleSaved(updated) {
    setVideos(prev => prev.map(v => v._id === updated._id ? updated : v));
  }

  async function handleToggle(video) {
    try {
      const updated = await updateInstructionVideo(video._id, { isActive: !video.isActive });
      setVideos(prev => prev.map(v => v._id === updated._id ? updated : v));
    } catch (e) {
      setErr(e.response?.data?.message || 'Toggle failed');
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this instruction video? This cannot be undone.')) return;
    try {
      await deleteInstructionVideo(id);
      setVideos(prev => prev.filter(v => v._id !== id));
    } catch (e) {
      setErr(e.response?.data?.message || 'Delete failed');
    }
  }

  const now = new Date();
  const filtered = videos.filter(v => {
    if (filter === 'active')   return v.isActive && (!v.expiryDate || new Date(v.expiryDate) > now);
    if (filter === 'inactive') return !v.isActive;
    if (filter === 'expired')  return v.expiryDate && new Date(v.expiryDate) <= now;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-gray-800">Instruction Videos</h2>
          <p className="text-sm text-gray-400 mt-0.5">Upload and manage tutorial videos shown to app users</p>
        </div>
        <button onClick={() => setModal('upload')}
          className="rounded-md bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700 flex items-center gap-2">
          <span>⬆</span> Upload Video
        </button>
      </div>

      {err && <p className="rounded bg-red-50 p-3 text-sm text-red-600">{err}</p>}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200">
        {[['list', '📋 Videos'], ['analytics', '📊 Analytics']].map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium ${tab === t ? 'border-b-2 border-purple-600 text-purple-700' : 'text-gray-500 hover:text-gray-700'}`}>
            {label}
          </button>
        ))}
      </div>

      {/* ── List tab ── */}
      {tab === 'list' && (
        <div className="space-y-4">
          <div className="flex gap-2 flex-wrap">
            {['all', 'active', 'inactive', 'expired'].map(f => (
              <button key={f} onClick={() => setFilter(f)}
                className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${filter === f ? 'bg-purple-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                {f}
              </button>
            ))}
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
                    {['Preview', 'Title', 'Audience', 'Priority', 'Size', 'Impressions', 'Active', '', ''].map((h, i) => (
                      <th key={i} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-gray-400">
                        <div className="flex flex-col items-center gap-2">
                          <span className="text-4xl">🎬</span>
                          <p>No instruction videos yet. Click <strong>Upload Video</strong> to add one.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                  {filtered.map(v => (
                    <tr key={v._id} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        {v.videoUrl ? (
                          <video src={v.videoUrl} className="w-24 h-14 rounded object-cover bg-black" />
                        ) : (
                          <div className="w-24 h-14 rounded bg-gray-100 flex items-center justify-center text-gray-300 text-2xl">🎬</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-gray-800 max-w-[180px]">
                        <p className="truncate">{v.title}</p>
                        {v.description && <p className="text-xs text-gray-400 truncate mt-0.5">{v.description}</p>}
                      </td>
                      <td className="px-4 py-3 capitalize text-gray-600">{v.targetAudience}</td>
                      <td className="px-4 py-3 text-gray-600">{v.priority}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{fmtBytes(v.videoSizeBytes)}</td>
                      <td className="px-4 py-3 text-gray-600">{v.impressions ?? 0}</td>
                      <td className="px-4 py-3">
                        <input type="checkbox" checked={!!v.isActive} onChange={() => handleToggle(v)}
                          className="h-4 w-4 rounded border-gray-300 text-purple-600 cursor-pointer" />
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => setModal(v)}
                          className="rounded bg-purple-100 px-2 py-1 text-xs font-medium text-purple-700 hover:bg-purple-200">
                          Edit
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => handleDelete(v._id)}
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
      )}

      {/* ── Analytics tab ── */}
      {tab === 'analytics' && (
        <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-gray-100 text-sm">
            <thead className="bg-gray-50">
              <tr>
                {['Title', 'Impressions', 'Unique Viewers', 'Starts', 'Completions', 'Completion %', 'Clicks', 'Click %', 'Dismissals'].map((h, i) => (
                  <th key={i} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {videos.length === 0 && (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-gray-400">No data.</td></tr>
              )}
              {videos.map(v => {
                const compPct  = v.videoStarts > 0  ? ((v.videoCompletions / v.videoStarts) * 100).toFixed(1)  : '0.0';
                const clickPct = v.impressions  > 0 ? ((v.clicks / v.impressions) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={v._id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-800 max-w-[200px] truncate">{v.title}</td>
                    <td className="px-4 py-3 text-gray-600">{v.impressions ?? 0}</td>
                    <td className="px-4 py-3 text-gray-600">{v.uniqueViewers?.length ?? 0}</td>
                    <td className="px-4 py-3 text-gray-600">{v.videoStarts ?? 0}</td>
                    <td className="px-4 py-3 text-gray-600">{v.videoCompletions ?? 0}</td>
                    <td className="px-4 py-3">
                      <span className={`font-medium ${Number(compPct) >= 50 ? 'text-green-600' : 'text-orange-500'}`}>{compPct}%</span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{v.clicks ?? 0}</td>
                    <td className="px-4 py-3 text-gray-600">{clickPct}%</td>
                    <td className="px-4 py-3 text-gray-600">{v.dismissals ?? 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modals */}
      {modal === 'upload' && (
        <UploadModal onClose={() => setModal(null)} onUploaded={handleUploaded} />
      )}
      {modal && modal !== 'upload' && (
        <EditModal video={modal} onClose={() => setModal(null)} onSaved={handleSaved} />
      )}
    </div>
  );
}
