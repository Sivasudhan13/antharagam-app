const STATUS_STYLES = {
  active: 'bg-green-100 text-green-700',
  approved: 'bg-green-100 text-green-700',
  paid: 'bg-green-100 text-green-700',
  success: 'bg-green-100 text-green-700',
  connected: 'bg-green-100 text-green-700',
  suspended: 'bg-amber-100 text-amber-700',
  pending: 'bg-amber-100 text-amber-700',
  requested: 'bg-amber-100 text-amber-700',
  ringing: 'bg-amber-100 text-amber-700',
  processing: 'bg-blue-100 text-blue-700',
  under_review: 'bg-blue-100 text-blue-700',
  initiated: 'bg-blue-100 text-blue-700',
  banned: 'bg-red-100 text-red-700',
  rejected: 'bg-red-100 text-red-700',
  failed: 'bg-red-100 text-red-700',
  missed: 'bg-red-100 text-red-700',
  ended: 'bg-gray-100 text-gray-700',
};

export default function Badge({ status }) {
  const normalized = String(status || '').toLowerCase();
  const cls = STATUS_STYLES[normalized] || 'bg-gray-100 text-gray-700';
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {normalized || 'unknown'}
    </span>
  );
}
