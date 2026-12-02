// Badge class for a campaign recipient's status.
export function recipientBadge(status: string): string {
  if (status === 'sent') return 'badge badge-approved';
  if (status === 'failed') return 'badge badge-rejected';
  if (status === 'blocked') return 'badge badge-blocked';
  return 'badge badge-pending';
}
