import { useState, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ChatBubbleIcon } from '../components/Icons';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(username, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-b from-accent/10 via-surface to-surface px-4 dark:from-accent/15 dark:via-surface-dark dark:to-surface-dark">
      <div className="w-full max-w-sm animate-slide-up">
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex h-20 w-20 items-center justify-center rounded-[1.6rem] bg-gradient-to-br from-accent to-accent-deep shadow-lg shadow-accent/30">
            <ChatBubbleIcon className="h-10 w-10 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Family Chat</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">Private space for the people you love</p>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username"
            autoCapitalize="none"
            autoComplete="username"
            required
            className="w-full rounded-2xl border border-hairline bg-surface px-4 py-3.5 text-[15px] text-gray-900 outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20 dark:border-hairline-dark dark:bg-panel-dark dark:text-white"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            autoComplete="current-password"
            required
            className="w-full rounded-2xl border border-hairline bg-surface px-4 py-3.5 text-[15px] text-gray-900 outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20 dark:border-hairline-dark dark:bg-panel-dark dark:text-white"
          />

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400 animate-fade-in">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-2xl bg-accent py-3.5 font-semibold text-white shadow-lg shadow-accent/25 transition hover:bg-accent-deep active:scale-[0.98] disabled:opacity-60"
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-gray-400 dark:text-gray-500">
          Accounts are created by the family admin.
        </p>
      </div>
    </div>
  );
}
