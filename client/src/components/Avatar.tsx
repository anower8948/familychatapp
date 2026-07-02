import { useMemo } from 'react';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: number;
  online?: boolean;
  /** Show the green online dot (chat list, headers) */
  showPresence?: boolean;
}

const GRADIENTS = [
  'from-pink-500 to-rose-400',
  'from-orange-500 to-amber-400',
  'from-green-500 to-emerald-400',
  'from-teal-500 to-cyan-400',
  'from-blue-500 to-indigo-400',
  'from-violet-500 to-purple-400',
  'from-fuchsia-500 to-pink-400',
  'from-red-500 to-orange-400',
];

/** Circular avatar with photo or colored initials, iMessage-style. */
export default function Avatar({ name, src, size = 44, online = false, showPresence = false }: AvatarProps) {
  const initials = useMemo(() => {
    const parts = name.trim().split(/\s+/);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
  }, [name]);

  const gradient = useMemo(() => {
    let hash = 0;
    for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
    return GRADIENTS[Math.abs(hash) % GRADIENTS.length];
  }, [name]);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {src ? (
        <img
          src={src}
          alt={name}
          className="h-full w-full rounded-full object-cover"
          draggable={false}
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br ${gradient} font-semibold text-white select-none`}
          style={{ fontSize: size * 0.38 }}
        >
          {initials}
        </div>
      )}
      {showPresence && online && (
        <span
          className="absolute bottom-0 right-0 block rounded-full bg-green-500 ring-2 ring-surface dark:ring-surface-dark"
          style={{ width: size * 0.28, height: size * 0.28 }}
        />
      )}
    </div>
  );
}
