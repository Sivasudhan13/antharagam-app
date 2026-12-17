import { NavLink } from 'react-router-dom';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: '📊' },
  { to: '/analytics', label: 'Analytics', icon: '📈' },
  { to: '/users', label: 'Users', icon: '👥' },
  { to: '/verifications', label: 'Verifications', icon: '✅' },
  { to: '/female-verification', label: 'Female Verify', icon: '👩' },
  { to: '/withdrawals', label: 'Withdrawals', icon: '💸' },
  { to: '/calls', label: 'Calls', icon: '📞' },
  { to: '/feedback', label: 'Feedback', icon: '💬' },
  { to: '/notifications', label: 'Notifications', icon: '🔔' },
  { to: '/advertisements', label: 'Instruction Videos', icon: '🎬' },
  { to: '/gifts',          label: 'Gift Types',      icon: '🎁' },
  { to: '/transactions', label: 'Transactions', icon: '🐒' },
  { to: '/reports', label: 'Reports', icon: '🚨' },
  { to: '/settings', label: 'Settings', icon: '⚙️' },
];

export default function Sidebar({ pendingVerifications = 0, pendingWithdrawals = 0, openFeedbacks = 0, femalesPendingAdminVerification = 0 }) {
  return (
    <aside className="flex w-60 flex-col bg-sidebar text-white">
      <div className="px-5 py-6 text-lg font-semibold tracking-wide">Antharangam</div>
      <nav className="flex-1 space-y-1 px-3">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex items-center justify-between rounded-md px-3 py-2 text-sm transition ${
                isActive ? 'bg-accent text-white' : 'text-purple-100 hover:bg-white/10'
              }`
            }
          >
            <span className="flex items-center gap-2">
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </span>
            {item.to === '/verifications' && pendingVerifications > 0 ? (
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">
                {pendingVerifications}
              </span>
            ) : null}
            {item.to === '/withdrawals' && pendingWithdrawals > 0 ? (
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">
                {pendingWithdrawals}
              </span>
            ) : null}
            {item.to === '/feedback' && openFeedbacks > 0 ? (
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">
                {openFeedbacks}
              </span>
            ) : null}
            {item.to === '/female-verification' && femalesPendingAdminVerification > 0 ? (
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">
                {femalesPendingAdminVerification}
              </span>
            ) : null}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
