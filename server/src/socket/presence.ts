/**
 * In-memory presence tracking. A user is "online" while they have at least
 * one connected socket. Survives multiple tabs/devices per user.
 */
const sockets = new Map<string, Set<string>>(); // userId -> socketIds

export function addSocket(userId: string, socketId: string): boolean {
  let set = sockets.get(userId);
  if (!set) {
    set = new Set();
    sockets.set(userId, set);
  }
  set.add(socketId);
  return set.size === 1; // true when the user just came online
}

export function removeSocket(userId: string, socketId: string): boolean {
  const set = sockets.get(userId);
  if (!set) return false;
  set.delete(socketId);
  if (set.size === 0) {
    sockets.delete(userId);
    return true; // true when the user just went offline
  }
  return false;
}

export function isUserOnline(userId: string): boolean {
  return sockets.has(userId);
}

export function onlineUserIds(): string[] {
  return [...sockets.keys()];
}
