// LocalStorage-backed stores. Connections are shared app-wide via a provider so
// that data fetched on login (the user's connections) shows on every page;
// templates stay a simple per-component hook.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import type { Connection } from './api/types';

export interface Template {
  id: string;
  name: string; // must match an Approved template name in WhatsApp Manager
  language: string;
  /** Named placeholders for the body, in order. e.g. ["customer", "order_id"] */
  variables: string[];
  // Optional content used for the live preview.
  header?: string;
  body?: string;
  footer?: string;
  buttonText?: string;
  buttonUrl?: string;
}

export interface ListStore<T> {
  items: T[];
  add: (item: T) => void;
  remove: (predicate: (item: T) => boolean) => void;
  /** Insert/replace items by `id` (existing kept, incoming overrides). */
  mergeById: (incoming: T[]) => void;
  setItems: Dispatch<SetStateAction<T[]>>;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

// Generic persisted-list hook.
function usePersistentList<T extends { id: string | number }>(key: string): ListStore<T> {
  const [items, setItems] = useState<T[]>(() => read<T[]>(key, []));

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(items));
  }, [key, items]);

  const add = useCallback((item: T) => setItems((prev) => [item, ...prev]), []);
  const remove = useCallback(
    (predicate: (item: T) => boolean) => setItems((prev) => prev.filter((i) => !predicate(i))),
    [],
  );
  const mergeById = useCallback((incoming: T[]) => {
    setItems((prev) => {
      const map = new Map(prev.map((i) => [String(i.id), i]));
      for (const it of incoming) map.set(String(it.id), it);
      return [...map.values()];
    });
  }, []);

  return { items, add, remove, mergeById, setItems };
}

// ---- Connections: shared via context so all pages see the same list ----
const ConnectionsContext = createContext<ListStore<Connection> | null>(null);

export function ConnectionsProvider({ children }: { children: ReactNode }) {
  const store = usePersistentList<Connection>('wa.connections');
  return <ConnectionsContext.Provider value={store}>{children}</ConnectionsContext.Provider>;
}

export function useConnections(): ListStore<Connection> {
  const ctx = useContext(ConnectionsContext);
  if (!ctx) throw new Error('useConnections must be used inside <ConnectionsProvider>');
  return ctx;
}

// ---- Templates: local-only, per component ----
export const useTemplates = () => usePersistentList<Template>('wa.templates');
