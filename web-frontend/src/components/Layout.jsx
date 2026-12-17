import { useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import { getDashboard } from '../api/admin';

export default function Layout() {
  const navigate = useNavigate();
  const [badges, setBadges] = useState({ pendingVerifications: 0, pendingWithdrawals: 0, openFeedbacks: 0, femalesPendingAdminVerification: 0 });

  useEffect(() => {
    let active = true;
    getDashboard()
      .then((data) => {
        if (!active) return;
        setBadges({
          pendingVerifications: data.pendingVerifications || 0,
          pendingWithdrawals: data.pendingWithdrawals || 0,
          openFeedbacks: data.openFeedbacks || 0,
          femalesPendingAdminVerification: data.femalesPendingAdminVerification || 0,
        });
      })
      .catch(() => {
        // Badges stay at 0; the 401 interceptor handles auth errors.
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_user');
    navigate('/login');
  };

  let adminName = 'Admin';
  try {
    const stored = localStorage.getItem('admin_user');
    if (stored) {
      adminName = JSON.parse(stored).name || adminName;
    }
  } catch {
    // keep default name
  }

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar
        pendingVerifications={badges.pendingVerifications}
        pendingWithdrawals={badges.pendingWithdrawals}
        openFeedbacks={badges.openFeedbacks}
        femalesPendingAdminVerification={badges.femalesPendingAdminVerification}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b border-gray-200 bg-white px-6 py-4">
          <h1 className="text-lg font-semibold text-gray-800">Antharangam Admin</h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-600">{adminName}</span>
            <button
              onClick={handleLogout}
              className="rounded-md bg-accent px-3 py-1.5 text-sm text-white hover:bg-accentLight"
            >
              Logout
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
