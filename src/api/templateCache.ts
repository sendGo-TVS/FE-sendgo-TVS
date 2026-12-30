// Caches WhatsApp templates fetched per connection in localStorage, so the
// Templates page shows data immediately without a manual refresh.

import { api } from './client';
import type { TemplatesResponse, WhatsAppTemplate } from './types';

const KEY = 'wa.templateCache';

type Cache = Record<number, WhatsAppTemplate[]>;

function readCache(): Cache {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Cache) : {};
  } catch {
    return {};
  }
}

export function getCachedTemplates(connectionId: number): WhatsAppTemplate[] | undefined {
  return readCache()[connectionId];
}

export function setCachedTemplates(connectionId: number, list: WhatsAppTemplate[]) {
  const cache = readCache();
  cache[connectionId] = list;
  localStorage.setItem(KEY, JSON.stringify(cache));
}

// Drops a connection's cached templates (e.g. after the connection is deleted).
export function clearCachedTemplates(connectionId: number) {
  const cache = readCache();
  delete cache[connectionId];
  localStorage.setItem(KEY, JSON.stringify(cache));
}

// Fetches templates for a connection and updates the cache.
export async function fetchTemplates(connectionId: number): Promise<WhatsAppTemplate[]> {
  const res = await api.get<TemplatesResponse>(`/v1/whatsapp/${connectionId}/templates`);
  const list = res.data ?? [];
  setCachedTemplates(connectionId, list);
  return list;
}
