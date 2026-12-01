import { useEffect, useRef, useState } from 'react';
import { api, ApiCallError } from '../../api/client';
import type { Tag, TagNumbersResponse } from '../../api/types';

interface TagPickerProps {
  connectionId: number | string | null;
  selectedTagId: number | null;
  onTagSelected: (tag: Tag | null, phoneNumbers: string[]) => void;
  disabled?: boolean;
}

export default function TagPicker({
  connectionId,
  selectedTagId,
  onTagSelected,
  disabled,
}: TagPickerProps) {
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingNumbers, setLoadingNumbers] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedTag, setLoadedTag] = useState<Tag | null>(null);
  const [loadedCount, setLoadedCount] = useState<number>(0);
  // Bumped on every connection or tag change, so a slow load for an old choice is ignored.
  const requestSeq = useRef(0);

  useEffect(() => {
    requestSeq.current += 1;
    setLoadingNumbers(false);
    setLoadedTag(null);
    setLoadedCount(0);
    if (!connectionId) {
      setTags([]);
      setLoadedTag(null);
      setLoadedCount(0);
      return;
    }

    setLoading(true);
    setError(null);
    api
      .get<{ tags: Tag[] }>(`/v1/tags?account_id=${Number(connectionId)}`)
      .then((res) => {
        setTags(res.tags ?? []);
      })
      .catch((err) => {
        setError(err instanceof ApiCallError ? err.message : String(err));
      })
      .finally(() => {
        setLoading(false);
      });
  }, [connectionId]);

  async function handleTagChange(tagIdStr: string) {
    const seq = ++requestSeq.current;
    if (!tagIdStr) {
      setLoadedTag(null);
      setLoadedCount(0);
      onTagSelected(null, []);
      return;
    }

    const tagId = Number(tagIdStr);
    const chosenTag = tags.find((t) => t.id === tagId) ?? null;
    if (!chosenTag || !connectionId) return;

    setLoadingNumbers(true);
    setError(null);
    try {
      // The API returns at most 100 numbers per page, so load every page.
      const phones: string[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const res = await api.get<TagNumbersResponse>(
          `/v1/tags/${tagId}/numbers?account_id=${Number(connectionId)}&limit=100&page=${page}`,
        );
        if (seq !== requestSeq.current) return;
        phones.push(...res.numbers.map((n) => n.phone_number));
        totalPages = res.pagination.totalPages;
        page += 1;
      } while (page <= totalPages);

      const unique = [...new Set(phones)];
      setLoadedTag(chosenTag);
      setLoadedCount(unique.length);
      onTagSelected(chosenTag, unique);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setError(err instanceof ApiCallError ? err.message : String(err));
    } finally {
      if (seq === requestSeq.current) setLoadingNumbers(false);
    }
  }

  return (
    <div className="tag-campaign-picker">
      <label>
        Select Tag
        <select
          className="select block"
          value={selectedTagId ? String(selectedTagId) : ''}
          onChange={(e) => handleTagChange(e.target.value)}
          disabled={disabled || loading || tags.length === 0}
        >
          <option value="">
            {loading
              ? 'Loading tags…'
              : tags.length === 0
                ? 'No tags available for this connection'
                : 'Choose a tag…'}
          </option>
          {tags.map((t) => (
            <option key={t.id} value={String(t.id)}>
              {t.tag}
            </option>
          ))}
        </select>
      </label>

      {error && <div className="callout callout-bad small">{error}</div>}

      {loadingNumbers && <p className="muted small">Loading tag recipients…</p>}

      {loadedTag && !loadingNumbers && (
        <div className="tag-loaded-banner">
          <div>
            ✓ <span className="tag-loaded-count">{loadedCount}</span> recipient
            {loadedCount === 1 ? '' : 's'} loaded from tag <strong>"{loadedTag.tag}"</strong>
          </div>
          <span className="badge badge-info">🔒 Isolated Audience</span>
        </div>
      )}
    </div>
  );
}
