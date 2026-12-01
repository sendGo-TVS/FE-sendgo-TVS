import type { Tag, TagNumber, TagPagination } from '../../api/types';

interface TagNumbersTableProps {
  tag: Tag | null;
  numbers: TagNumber[];
  pagination: TagPagination | null;
  search: string;
  onSearchChange: (search: string) => void;
  onPageChange: (page: number) => void;
  onRemoveNumber: (phoneNumber: string) => Promise<void>;
  loading: boolean;
}

export default function TagNumbersTable({
  tag,
  numbers,
  pagination,
  search,
  onSearchChange,
  onRemoveNumber,
  onPageChange,
  loading,
}: TagNumbersTableProps) {
  if (!tag) {
    return (
      <div className="card tag-empty-state">
        <p className="muted">Select a tag from the left panel to view its contacts.</p>
      </div>
    );
  }

  function formatDate(iso: string) {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return iso;
    }
  }

  return (
    <div className="card tag-numbers-panel">
      <div className="tag-header-bar">
        <div className="tag-header-info">
          <h2>
            {tag.tag}
            <span className="tag-isolation-badge" title="Only numbers tagged here are visible">
              🔒 Isolated Audience
            </span>
          </h2>
          <span className="muted small">
            {pagination ? `${pagination.total} contact${pagination.total === 1 ? '' : 's'}` : ''}
          </span>
        </div>

        <div className="numbers-search-bar">
          <input
            type="search"
            className="numbers-search-input"
            placeholder="Search numbers…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="tag-empty-state">
          <p className="muted">Loading numbers…</p>
        </div>
      ) : numbers.length === 0 ? (
        <div className="tag-empty-state">
          <p className="muted">
            {search ? 'No numbers match your search.' : 'No phone numbers assigned to this tag yet.'}
          </p>
        </div>
      ) : (
        <>
          <table className="tag-numbers-table">
            <thead>
              <tr>
                <th>Phone Number</th>
                <th>Assigned Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {numbers.map((item) => (
                <tr key={item.id}>
                  <td className="tag-number-cell">{item.phone_number}</td>
                  <td className="muted small">{formatDate(item.created_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-ghost small tag-remove-btn"
                      title="Remove from tag"
                      onClick={() => onRemoveNumber(item.phone_number)}
                    >
                      Remove ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {pagination && pagination.totalPages > 1 && (
            <div className="tag-pagination">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="tag-pagination-btns">
                <button
                  type="button"
                  className="btn-secondary small"
                  disabled={pagination.page <= 1}
                  onClick={() => onPageChange(pagination.page - 1)}
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  className="btn-secondary small"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => onPageChange(pagination.page + 1)}
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
