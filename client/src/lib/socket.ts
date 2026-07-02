import { io, Socket } from 'socket.io-client';
import { getToken } from './api';

let socket: Socket | null = null;

/** Single shared socket, authenticated with the JWT. */
export function connectSocket(): Socket {
  if (socket?.connected) return socket;
  socket?.disconnect();
  socket = io('/', {
    auth: { token: getToken() },
    transports: ['websocket', 'polling'],
  });
  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
}
