import { useState, useRef, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, uploadFile } from '../lib/api';
import { User } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/Avatar';
import { BackIcon, CameraIcon } from '../components/Icons';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(user!.displayName);
  const [status, setStatus] = useState(user!.status);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState<number | null>(null);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setBusy(true);
    try {
      const { user: updated } = await api<{ user: User }>('/api/users/me', {
        method: 'PUT',
        body: { displayName, status },
      });
      setUser(updated);
      setMessage({ ok: true, text: 'Profile saved.' });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Failed to save' });
    } finally {
      setBusy(false);
    }
  };

  const uploadAvatar = async (file: File) => {
    setMessage(null);
    setAvatarProgress(0);
    try {
      const { user: updated } = await uploadFile('/api/users/me/avatar', 'avatar', file, file.name, setAvatarProgress);
      setUser(updated);
      setMessage({ ok: true, text: 'Profile photo updated.' });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Upload failed' });
    } finally {
      setAvatarProgress(null);
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-lg flex-col overflow-y-auto bg-surface dark:bg-surface-dark">
      <header className="safe-top sticky top-0 z-10 flex items-center gap-2 border-b border-hairline bg-surface/90 px-2 py-3 backdrop-blur dark:border-hairline-dark dark:bg-surface-dark/90">
        <button onClick={() => navigate(-1)} className="rounded-full p-1.5 text-accent" aria-label="Back">
          <BackIcon />
        </button>
        <h1 className="text-lg font-bold text-gray-900 dark:text-white">My profile</h1>
      </header>

      <div className="flex flex-col items-center gap-6 p-6">
        {/* Avatar with camera button */}
        <div className="relative">
          <Avatar name={user!.displayName} src={user!.avatar} size={112} />
          <button
            onClick={() => fileRef.current?.click()}
            className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full bg-accent text-white shadow-lg transition active:scale-90"
            aria-label="Change photo"
          >
            <CameraIcon className="h-4.5 w-4.5" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void uploadAvatar(f);
              e.target.value = '';
            }}
          />
          {avatarProgress !== null && (
            <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-sm font-semibold text-white">
              {avatarProgress}%
            </div>
          )}
        </div>

        <div className="text-center">
          <p className="text-xl font-bold text-gray-900 dark:text-white">{user!.displayName}</p>
          <p className="text-sm text-gray-400">@{user!.username}</p>
        </div>

        <form onSubmit={save} className="w-full space-y-3">
          <label className="block">
            <span className="mb-1 block px-1 text-xs font-semibold uppercase tracking-wide text-gray-400">Display name</span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={50}
              required
              className="w-full rounded-xl border border-hairline bg-panel px-3.5 py-2.5 text-[15px] text-gray-900 outline-none focus:border-accent dark:border-hairline-dark dark:bg-panel-dark dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block px-1 text-xs font-semibold uppercase tracking-wide text-gray-400">Status</span>
            <input
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              maxLength={120}
              placeholder="What's on your mind?"
              className="w-full rounded-xl border border-hairline bg-panel px-3.5 py-2.5 text-[15px] text-gray-900 outline-none focus:border-accent dark:border-hairline-dark dark:bg-panel-dark dark:text-white"
            />
          </label>

          {message && (
            <p className={`text-sm ${message.ok ? 'text-green-600' : 'text-red-500'} animate-fade-in`}>{message.text}</p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-accent py-3 font-semibold text-white transition active:scale-[0.98] disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      </div>
    </div>
  );
}
