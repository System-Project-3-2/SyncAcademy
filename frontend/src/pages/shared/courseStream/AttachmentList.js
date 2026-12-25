// SPDX-License-Identifier: MIT
import React from 'react';
import { Box, Chip } from '@mui/material';
import { InsertDriveFile as DocIcon, Link as LinkIcon } from '@mui/icons-material';
import { isImageAttachment } from './helpers';

// ─── Attachment Display ───────────────────────────────────────────────────────

const AttachmentList = ({ attachments = [], links = [] }) => {
  if (!attachments.length && !links.length) return null;
  return (
    <Box sx={{ mt: 1.5, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
      {attachments.map((att, i) =>
        isImageAttachment(att) ? (
          <Box
            key={i}
            component="a"
            href={att.fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            sx={{
              display: 'block', width: 100, height: 80, borderRadius: 2,
              overflow: 'hidden', border: '1px solid', borderColor: 'divider', flexShrink: 0,
            }}
          >
            <img src={att.fileUrl} alt={att.fileName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </Box>
        ) : (
          <Chip
            key={i}
            icon={<DocIcon />}
            label={att.fileName || 'File'}
            size="small"
            variant="outlined"
            component="a"
            href={att.fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            clickable
            sx={{ maxWidth: 200 }}
          />
        )
      )}
      {links.filter(Boolean).map((link, i) => (
        <Chip
          key={`link-${i}`}
          icon={<LinkIcon />}
          label={link.length > 40 ? link.slice(0, 40) + '...' : link}
          size="small"
          variant="outlined"
          component="a"
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          clickable
          color="primary"
          sx={{ maxWidth: 220 }}
        />
      ))}
    </Box>
  );
};

export default AttachmentList;
