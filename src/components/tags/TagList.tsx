import { FormEvent, useState } from 'react';
import type { Tag } from '../../api/types';

interface TagListProps {
  tags: Tag[];
  activeTagId: number | null;
  onSelectTag: (tag: Tag) => void;
  onCreateTag: (tagName: string) => Promise<void>;
  onRenameTag: (tagId: number, newName: string) => Promise<void>;
  onDeleteTag: (tagId: number) => Promise<void>;
  loading: boolean;
}

export default function TagList({
  tags,
  activeTagId,
  onSelectTag,
  onCreateTag,
  onRenameTag,
  onDeleteTag,
  loading,
}: TagListProps) {
  const [newTagName, setNewTagName] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    setCreating(true);
    try {
      await onCreateTag(trimmed);
      setNewTagName('');
    } finally {
      setCreating(false);
    }
  }

  function startRename(tag: Tag, e: React.MouseEvent) {
    e.stopPropagation();
    setEditingId(tag.id);
    setEditName(tag.tag);
  }

  async function handleRenameSubmit(tagId: number, e: FormEvent) {
    e.preventDefault();
    const trimmed = editName.trim();
    if (!trimmed) return;
    await onRenameTag(tagId, trimmed);
    setEditingId(null);
  }

  function handleDelete(tag: Tag, e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirm(`Delete tag "${tag.tag}"? Numbers will remain but unassigned from this tag.`)) {
      return;
    }
    onDeleteTag(tag.id);
  }

  return (
    <div className="card tags-sidebar">
      <div className="card-head">
        <h2>Tags ({tags.length})</h2>
      </div>

      <form className="tag-create-form" onSubmit={handleCreate}>
        <input
          type="text"
          placeholder="New tag name (e.g. VIP)"
          value={newTagName}
          onChange={(e) => setNewTagName(e.target.value)}
          disabled={creating || loading}
        />
        <button type="submit" className="btn" disabled={creating || !newTagName.trim()}>
          {creating ? 'Adding…' : '+ Add'}
        </button>
      </form>

      <div className="tags-list">
        {tags.length === 0 ? (
          <p className="muted small">No tags created yet. Create one above to segment contacts.</p>
        ) : (
          tags.map((tag) => {
            const isActive = activeTagId === tag.id;
            const isEditing = editingId === tag.id;

            return (
              <div
                key={tag.id}
                className={`tag-row${isActive ? ' active' : ''}`}
                onClick={() => onSelectTag(tag)}
                role="button"
                tabIndex={0}
              >
                {isEditing ? (
                  <form className="tag-edit-inline" onSubmit={(e) => handleRenameSubmit(tag.id, e)}>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      autoFocus
                    />
                    <button type="submit" className="btn small">Save</button>
                    <button
                      type="button"
                      className="btn-ghost small"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingId(null);
                      }}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <div className="tag-title-wrap">
                      <span className="tag-icon-dot" />
                      <span className="tag-name-text">{tag.tag}</span>
                    </div>

                    <div className="tag-row-actions">
                      <button
                        type="button"
                        className="btn-ghost small"
                        title="Rename tag"
                        onClick={(e) => startRename(tag, e)}
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className="btn-danger small"
                        title="Delete tag"
                        onClick={(e) => handleDelete(tag, e)}
                      >
                        ✕
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
