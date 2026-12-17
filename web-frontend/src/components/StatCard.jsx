export default function StatCard({ title, value, icon, note }) {
  return (
    <div className="rounded-xl border border-purple-100 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{title}</p>
          <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
          {note ? <p className="mt-1 text-xs text-gray-400">{note}</p> : null}
        </div>
        {icon ? <div className="text-3xl leading-none">{icon}</div> : null}
      </div>
    </div>
  );
}
