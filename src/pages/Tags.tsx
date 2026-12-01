import { useEffect, useState } from 'react';
import { api, ApiCallError } from '../api/client';
import type { AddNumbersResponse, Tag, TagNumber, TagNumbersResponse, TagPagination } from '../api/types';
import { useConnections } from '../storage';
import { useToast } from '../components/Toast';
import TagList from '../components/tags/TagList';
import TagNumbersTable from '../components/tags/TagNumbersTable';
import AddTagNumbersForm from '../components/tags/AddTagNumbersForm';

export default function Tags() {
  const { items: connections } = useConnections();
  const toast = useToast();

  const [connectionId, setConnectionId] = useState<string>(
    connections[0] ? String(connections[0].id) : '',
  );

  const [tags, setTags] = useState<Tag[]>([]);
  const [activeTag, setActiveTag] = useState<Tag | null>(null);
  const [numbers, setNumbers] = useState<TagNumber[]>([]);
  const [pagination, setPagination] = useState<TagPagination | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [loadingTags, setLoadingTags] = useState(false);
  const [loadingNumbers, setLoadingNumbers] = useState(false);
  const [addingNumbers, setAddingNumbers] = useState(false);

  // Auto-select first connection if none selected
  useEffect(() => {
    if (!connectionId && connections[0]) {
      setConnectionId(String(connections[0].id));
    }
  }, [connections, connectionId]);

  // Load tags when connection changes
  useEffect(() => {
    if (!connectionId) {
      setTags([]);
      setActiveTag(null);
      setNumbers([]);
      return;
    }

    loadTags(Number(connectionId));
  }, [connectionId]);

  async function loadTags(connId: number) {
    setLoadingTags(true);
    try {
      const res = await api.get<{ tags: Tag[] }>(`/v1/tags?account_id=${connId}`);
      const list = res.tags ?? [];
      setTags(list);
      // If active tag is no longer in list, reset to first tag
      if (list.length > 0) {
        setActiveTag((prev) => (prev && list.some((t) => t.id === prev.id) ? prev : list[0]));
      } else {
        setActiveTag(null);
        setNumbers([]);
      }
    } catch (err) {
      toast.error(err instanceof ApiCallError ? err.message : String(err));
    } finally {
      setLoadingTags(false);
    }
  }

  // Load numbers when activeTag, page, or search changes
  useEffect(() => {
    if (!activeTag || !connectionId) {
      setNumbers([]);
      setPagination(null);
      return;
    }

    loadTagNumbers(activeTag.id, Number(connectionId), page, search);
  }, [activeTag?.id, connectionId, page, search]);

  async function loadTagNumbers(tagId: number, connId: number, currentPage: number, searchQuery: string) {
    setLoadingNumbers(true);
    try {
      const searchParam = searchQuery.trim() ? `&search=${encodeURIComponent(searchQuery.trim())}` : '';
      const res = await api.get<TagNumbersResponse>(
        `/v1/tags/${tagId}/numbers?account_id=${connId}&page=${currentPage}&limit=50${searchParam}`,
      );
      setNumbers(res.numbers ?? []);
      setPagination(res.pagination ?? null);
    } catch (err) {
      toast.error(err instanceof ApiCallError ? err.message : String(err));
    } finally {
      setLoadingNumbers(false);
    }
  }

  async function handleCreateTag(tagName: string) {
    if (!connectionId) return;
    try {
      const res = await api.post<{ tag: Tag }>('/v1/tags', {
        tag: tagName,
        account_id: Number(connectionId),
      });
      toast.success(`Tag "${res.tag.tag}" created`);
      await loadTags(Number(connectionId));
      setActiveTag(res.tag);
    } catch (err) {
      toast.error(err instanceof ApiCallError ? err.message : String(err));
    }
  }

  async function handleRenameTag(tagId: number, newName: string) {
    try {
      const res = await api.patch<{ tag: Tag }>(`/v1/tags/${tagId}`, {
        tag: newName,
      });
      toast.success(`Tag renamed to "${res.tag.tag}"`);
      setTags((prev) => prev.map((t) => (t.id === tagId ? res.tag : t)));
      if (activeTag?.id === tagId) setActiveTag(res.tag);
    } catch (err) {
      toast.error(err instanceof ApiCallError ? err.message : String(err));
    }
  }

  async function handleDeleteTag(tagId: number) {
    try {
      await api.del(`/v1/tags/${tagId}`);
      toast.success('Tag deleted');
      if (connectionId) await loadTags(Number(connectionId));
    } catch (err) {
      toast.error(err instanceof ApiCallError ? err.message : String(err));
    }
  }

  async function handleAddNumbers(phoneNumbers: string[]) {
    if (!activeTag || !connectionId) return;
    setAddingNumbers(true);
    try {
      const res = await api.post<AddNumbersResponse>(`/v1/tags/${activeTag.id}/numbers`, {
        phone_numbers: phoneNumbers,
      });

      let msg = `${res.added} number${res.added === 1 ? '' : 's'} added to "${activeTag.tag}"`;
      const skipped: string[] = [];
      if (res.existing > 0) skipped.push(`${res.existing} duplicate${res.existing === 1 ? '' : 's'}`);
      if (res.invalid && res.invalid > 0) skipped.push(`${res.invalid} invalid`);
      if (skipped.length > 0) {
        msg += ` (${skipped.join(', ')} skipped)`;
      }
      toast.success(msg);
      await loadTagNumbers(activeTag.id, Number(connectionId), page, search);
    } catch (err) {
      toast.error(err instanceof ApiCallError ? err.message : String(err));
    } finally {
      setAddingNumbers(false);
    }
  }

  async function handleRemoveNumber(phoneNumber: string) {
    if (!activeTag || !connectionId) return;
    if (!confirm(`Remove ${phoneNumber} from tag "${activeTag.tag}"?`)) return;

    try {
      await api.del(`/v1/tags/${activeTag.id}/numbers/${phoneNumber}?account_id=${Number(connectionId)}`);
      toast.success(`Removed ${phoneNumber} from "${activeTag.tag}"`);
      await loadTagNumbers(activeTag.id, Number(connectionId), page, search);
    } catch (err) {
      toast.error(err instanceof ApiCallError ? err.message : String(err));
    }
  }

  return (
    <div className="page">
      <header className="page-head dash-head">
        <div>
          <h1>Tags & Contacts</h1>
          <p className="muted">
            Segment your contacts with isolated tags. Phone numbers in one tag remain strictly separated from others.
          </p>
        </div>

        <div>
          <select
            className="select"
            value={connectionId}
            onChange={(e) => setConnectionId(e.target.value)}
          >
            <option value="">Select connection…</option>
            {connections.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.label ? `${c.label} · ${c.phone_number}` : c.phone_number}
              </option>
            ))}
          </select>
        </div>
      </header>

      <div className="tags-layout">
        <TagList
          tags={tags}
          activeTagId={activeTag?.id ?? null}
          onSelectTag={(tag) => {
            setActiveTag(tag);
            setPage(1);
            setSearch('');
          }}
          onCreateTag={handleCreateTag}
          onRenameTag={handleRenameTag}
          onDeleteTag={handleDeleteTag}
          loading={loadingTags}
        />

        <div className="tag-numbers-panel">
          <AddTagNumbersForm
            tag={activeTag}
            onAddNumbers={handleAddNumbers}
            busy={addingNumbers}
          />

          <TagNumbersTable
            tag={activeTag}
            numbers={numbers}
            pagination={pagination}
            search={search}
            onSearchChange={(q) => {
              setSearch(q);
              setPage(1);
            }}
            onPageChange={setPage}
            onRemoveNumber={handleRemoveNumber}
            loading={loadingNumbers}
          />
        </div>
      </div>
    </div>
  );
}
