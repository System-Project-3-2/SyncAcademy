// SPDX-License-Identifier: MIT
// ─── Utility helpers ─────────────────────────────────────────────────────────

export const getInitials = (name = '') =>
  name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);

export const timeAgo = (date) => {
  try {
    const diff = Date.now() - new Date(date).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    if (d < 30) return `${d}d ago`;
    return new Date(date).toLocaleDateString();
  } catch { return ''; }
};

export const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);
export const isImageAttachment = (att) => att.fileType === 'image' || IMAGE_EXTS.has((att.fileName || '').slice((att.fileName || '').lastIndexOf('.')).toLowerCase());
