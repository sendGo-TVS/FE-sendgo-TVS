import { api } from './client';
import type { Connection } from './types';

// Every connection in the system (admin only), for linking connections to users.
export async function fetchAllConnections(): Promise<Connection[]> {
  const res = await api.get<{ connections: Connection[] }>('/v1/connections');
  return res.connections;
}

export const connectionLabel = (c: Connection) =>
  c.label ? `${c.label} · ${c.phone_number}` : c.phone_number;
