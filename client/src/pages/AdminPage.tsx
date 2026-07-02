import { useState, useEffect, useCallback, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { User, Conversation } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import Avatar from '../components/Avatar';
import Modal from '../components/Modal';
import { BackIcon, PlusIcon, TrashIcon, UsersIcon } from '../components/Icons';

type Tab = 'users' | 'groups';

/** Admin panel: manage accounts and group chats. Admin-only route. */
export default function AdminPage() {
  const { user } = useAuth();
  const { refreshUsers } = useChat();
  const navigate = useNavigate();

  const [tab, setTab] = useState<Tab>('users');
  const [users, setUsers] = useState<User[]>([]);
  const [groups, setGroups] = useState<Conversation[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [manageGroup, setManageGroup] = useState<Conversation | null>(null);

  const load = useCallback(async () => {
    try {
      const [u, g] = await Promise.all([
        api<{ users: User[] }>('/api/admin/users'),
        api<{ groups: Conversation[] }>('/api/admin/groups'),
      ]);
      setUsers(u.users);
      setGroups(g.groups);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const deleteUser = async (target: User) => {
    if (!confirm(`Delete ${target.displayName}'s account? Their direct chats will be removed. This cannot be undone.`)) return;
    try {
      await api(`/api/admin/users/${target._id}`, { method: 'DELETE' });
      await Promise.all([load(), refreshUsers()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete user');
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col overflow-y-auto bg-surface dark:bg-surface-dark">
      <header className="safe-top sticky top-0 z-10 flex items-center gap-2 border-b border-hairline bg-surface/90 px-2 py-3 backdrop-blur dark:border-hairline-dark dark:bg-surface-dark/90">
        <button onClick={() => navigate(-1)} className="rounded-full p-1.5 text-accent" aria-label="Back">
          <BackIcon />
        </button>
        <h1 className="flex-1 text-lg font-bold text-gray-900 dark:text-white">Admin panel</h1>
        <button
          onClick={() => (tab === 'users' ? setCreateUserOpen(true) : setCreateGroupOpen(true))}
          className="mr-2 flex items-center gap-1 rounded-full bg-accent px-3.5 py-1.5 text-sm font-semibold text-white transition active:scale-95"
        >
          <PlusIcon className="h-4 w-4" /> {tab === 'users' ? 'New user' : 'New group'}
        </button>
      </header>

      {/* Tabs */}
      <div className="flex gap-2 p-4 pb-2">
        {(['users', 'groups'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold capitalize transition ${
              tab === t ? 'bg-accent text-white' : 'bg-panel text-gray-600 dark:bg-panel-dark dark:text-gray-300'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {error && <p className="px-4 py-1 text-sm text-red-500">{error}</p>}

      <div className="flex-1 p-4 pt-2">
        {tab === 'users' ? (
          <div className="space-y-2">
            {users.map((u) => (
              <div key={u._id} className="flex items-center gap-3 rounded-2xl bg-panel p-3 dark:bg-panel-dark">
                <Avatar name={u.displayName} src={u.avatar} size={44} online={u.online} showPresence />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-gray-900 dark:text-white">
                    {u.displayName}
                    {u.role === 'admin' && (
                      <span className="ml-2 rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-bold uppercase text-accent">admin</span>
                    )}
                  </p>
                  <p className="truncate text-xs text-gray-500 dark:text-gray-400">@{u.username}</p>
                </div>
                <button
                  onClick={() => setResetTarget(u)}
                  className="rounded-full bg-surface px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-gray-100 dark:bg-white/10 dark:text-gray-200"
                >
                  Reset password
                </button>
                {u._id !== user!._id && (
                  <button
                    onClick={() => void deleteUser(u)}
                    className="rounded-full p-2 text-red-500 transition hover:bg-red-50 dark:hover:bg-red-500/10"
                    aria-label={`Delete ${u.displayName}`}
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {groups.length === 0 && (
              <div className="mt-12 flex flex-col items-center gap-2 text-gray-400">
                <UsersIcon className="h-10 w-10 opacity-40" />
                <p className="text-sm">No groups yet.</p>
              </div>
            )}
            {groups.map((g) => (
              <button
                key={g._id}
                onClick={() => setManageGroup(g)}
                className="flex w-full items-center gap-3 rounded-2xl bg-panel p-3 text-left transition hover:bg-gray-100 dark:bg-panel-dark dark:hover:bg-white/10"
              >
                <Avatar name={g.name ?? 'Group'} src={g.avatar} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-gray-900 dark:text-white">{g.name}</p>
                  <p className="truncate text-xs text-gray-500 dark:text-gray-400">{g.participants.length} members</p>
                </div>
                <span className="text-xs font-semibold text-accent">Manage</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {createUserOpen && (
        <CreateUserModal
          onClose={() => setCreateUserOpen(false)}
          onCreated={() => { void load(); void refreshUsers(); }}
        />
      )}
      {createGroupOpen && (
        <CreateGroupModal
          users={users.filter((u) => u._id !== user!._id)}
          onClose={() => setCreateGroupOpen(false)}
          onCreated={() => void load()}
        />
      )}
      {resetTarget && (
        <ResetPasswordModal target={resetTarget} onClose={() => setResetTarget(null)} />
      )}
      {manageGroup && (
        <ManageGroupModal
          group={manageGroup}
          allUsers={users}
          onClose={() => setManageGroup(null)}
          onChanged={(g) => { setManageGroup(g); void load(); }}
        />
      )}
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-hairline bg-panel px-3.5 py-2.5 text-sm text-gray-900 outline-none focus:border-accent dark:border-hairline-dark dark:bg-surface-dark dark:text-white';

function CreateUserModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api('/api/admin/users', { method: 'POST', body: { username, displayName, password } });
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Create user" onClose={onClose}>
      <form onSubmit={submit} className="space-y-2.5">
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username (lowercase)" autoCapitalize="none" required className={inputClass} />
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Display name" required className={inputClass} />
        <input type="text" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 6 chars)" required minLength={6} className={inputClass} />
        {error && <p className="text-sm text-red-500">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-accent py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? 'Creating…' : 'Create account'}
        </button>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ target, onClose }: { target: User; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api(`/api/admin/users/${target._id}/reset-password`, { method: 'POST', body: { password } });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Reset password — ${target.displayName}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-2.5">
        <input type="text" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password (min 6 chars)" required minLength={6} autoFocus className={inputClass} />
        {error && <p className="text-sm text-red-500">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-accent py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? 'Saving…' : 'Set new password'}
        </button>
      </form>
    </Modal>
  );
}

function CreateGroupModal({ users, onClose, onCreated }: { users: User[]; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api('/api/admin/groups', { method: 'POST', body: { name, memberIds: [...selected] } });
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Create group" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Group name" required autoFocus className={inputClass} />
        <div className="max-h-56 space-y-1 overflow-y-auto">
          {users.map((u) => (
            <label key={u._id} className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-gray-50 dark:hover:bg-white/5">
              <input type="checkbox" checked={selected.has(u._id)} onChange={() => toggle(u._id)} className="h-4 w-4 accent-[#0a84ff]" />
              <Avatar name={u.displayName} src={u.avatar} size={32} />
              <span className="text-sm text-gray-900 dark:text-white">{u.displayName}</span>
            </label>
          ))}
        </div>
        {error && <p className="text-sm text-red-500">{error}</p>}
        <button type="submit" disabled={busy || selected.size === 0} className="w-full rounded-xl bg-accent py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? 'Creating…' : `Create group (${selected.size} selected)`}
        </button>
      </form>
    </Modal>
  );
}

function ManageGroupModal({ group, allUsers, onClose, onChanged }: {
  group: Conversation; allUsers: User[]; onClose: () => void; onChanged: (g: Conversation) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const memberIds = new Set(group.participants.map((p) => p._id));

  const change = async (userId: string, action: 'add' | 'remove') => {
    setBusy(true);
    setError(null);
    try {
      const { conversation } = await api<{ conversation: Conversation }>(
        `/api/admin/groups/${group._id}/members`,
        { method: 'PUT', body: { userId, action } }
      );
      onChanged({ ...group, ...conversation });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update group');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Members — ${group.name}`} onClose={onClose}>
      {error && <p className="mb-2 text-sm text-red-500">{error}</p>}
      <div className="max-h-80 space-y-1 overflow-y-auto">
        {allUsers.map((u) => {
          const isMember = memberIds.has(u._id);
          return (
            <div key={u._id} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
              <Avatar name={u.displayName} src={u.avatar} size={36} />
              <span className="min-w-0 flex-1 truncate text-sm text-gray-900 dark:text-white">{u.displayName}</span>
              <button
                disabled={busy}
                onClick={() => void change(u._id, isMember ? 'remove' : 'add')}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                  isMember
                    ? 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400'
                    : 'bg-accent/10 text-accent'
                }`}
              >
                {isMember ? 'Remove' : 'Add'}
              </button>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
