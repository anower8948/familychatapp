import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import Avatar from '../components/Avatar';
import { BackIcon, ChevronRightIcon, LogoutIcon, UsersIcon } from '../components/Icons';

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const { mode, setMode } = useTheme();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMessage, setPwMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwMessage(null);
    setPwBusy(true);
    try {
      await api('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setPwMessage({ ok: true, text: 'Password updated.' });
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPwMessage({ ok: false, text: err instanceof Error ? err.message : 'Failed' });
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-lg flex-col overflow-y-auto bg-surface dark:bg-surface-dark">
      <header className="safe-top sticky top-0 z-10 flex items-center gap-2 border-b border-hairline bg-surface/90 px-2 py-3 backdrop-blur dark:border-hairline-dark dark:bg-surface-dark/90">
        <button onClick={() => navigate('/')} className="rounded-full p-1.5 text-accent" aria-label="Back">
          <BackIcon />
        </button>
        <h1 className="text-lg font-bold text-gray-900 dark:text-white">Settings</h1>
      </header>

      <div className="space-y-6 p-4 pb-10">
        {/* Profile card */}
        <Link
          to="/profile"
          className="flex items-center gap-3 rounded-2xl bg-panel p-4 transition hover:bg-gray-100 dark:bg-panel-dark dark:hover:bg-white/10"
        >
          <Avatar name={user!.displayName} src={user!.avatar} size={56} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-gray-900 dark:text-white">{user!.displayName}</p>
            <p className="truncate text-sm text-gray-500 dark:text-gray-400">{user!.status}</p>
          </div>
          <ChevronRightIcon className="h-5 w-5 shrink-0 text-gray-400" />
        </Link>

        {/* Appearance */}
        <section>
          <h2 className="mb-2 px-1 text-sm font-semibold uppercase tracking-wide text-gray-400">Appearance</h2>
          <div className="flex gap-2 rounded-2xl bg-panel p-1.5 dark:bg-panel-dark">
            {(['light', 'dark', 'system'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`flex-1 rounded-xl py-2 text-sm font-medium capitalize transition ${
                  mode === m
                    ? 'bg-surface text-gray-900 shadow dark:bg-white/15 dark:text-white'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                {m === 'light' ? '☀️ Light' : m === 'dark' ? '🌙 Dark' : '⚙️ Auto'}
              </button>
            ))}
          </div>
        </section>

        {/* Change password */}
        <section>
          <h2 className="mb-2 px-1 text-sm font-semibold uppercase tracking-wide text-gray-400">Change password</h2>
          <form onSubmit={changePassword} className="space-y-2.5 rounded-2xl bg-panel p-4 dark:bg-panel-dark">
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              autoComplete="current-password"
              required
              className="w-full rounded-xl border border-hairline bg-surface px-3.5 py-2.5 text-sm text-gray-900 outline-none focus:border-accent dark:border-hairline-dark dark:bg-surface-dark dark:text-white"
            />
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 6 characters)"
              autoComplete="new-password"
              required
              minLength={6}
              className="w-full rounded-xl border border-hairline bg-surface px-3.5 py-2.5 text-sm text-gray-900 outline-none focus:border-accent dark:border-hairline-dark dark:bg-surface-dark dark:text-white"
            />
            {pwMessage && (
              <p className={`text-sm ${pwMessage.ok ? 'text-green-600' : 'text-red-500'}`}>{pwMessage.text}</p>
            )}
            <button
              type="submit"
              disabled={pwBusy}
              className="w-full rounded-xl bg-accent py-2.5 text-sm font-semibold text-white transition active:scale-[0.98] disabled:opacity-60"
            >
              {pwBusy ? 'Updating…' : 'Update password'}
            </button>
          </form>
        </section>

        {/* Admin */}
        {user!.role === 'admin' && (
          <Link
            to="/admin"
            className="flex items-center gap-3 rounded-2xl bg-panel p-4 transition hover:bg-gray-100 dark:bg-panel-dark dark:hover:bg-white/10"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
              <UsersIcon />
            </span>
            <span className="flex-1 font-medium text-gray-900 dark:text-white">Admin panel</span>
            <ChevronRightIcon className="h-5 w-5 text-gray-400" />
          </Link>
        )}

        {/* Logout */}
        <button
          onClick={() => { logout(); navigate('/login'); }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-red-50 py-3 font-semibold text-red-600 transition active:scale-[0.98] dark:bg-red-500/10 dark:text-red-400"
        >
          <LogoutIcon /> Log out
        </button>
      </div>
    </div>
  );
}
