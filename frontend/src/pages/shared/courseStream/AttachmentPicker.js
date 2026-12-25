// SPDX-License-Identifier: MIT
import React, { useState, useRef } from 'react';
import { Box, TextField, Button, Chip } from '@mui/material';
import {
  AttachFile as AttachIcon,
  Image as ImageIcon,
  InsertDriveFile as DocIcon,
  Link as LinkIcon,
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import { IMAGE_EXTS } from './helpers';

// ─── File / Link Picker ───────────────────────────────────────────────────────

const AttachmentPicker = ({ files, setFiles, links, setLinks }) => {
  const fileInputRef = useRef(null);
  const [linkInput, setLinkInput] = useState('');

  const handleAddLink = () => {
    const trimmed = linkInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\/.+/.test(trimmed)) {
      toast.error('Link must start with http:// or https://');
      return;
    }
    setLinks((prev) => [...prev, trimmed]);
    setLinkInput('');
  };

  return (
    <Box sx={{ mt: 1.5 }}>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt"
        style={{ display: 'none' }}
        onChange={(e) => {
          const chosen = Array.from(e.target.files || []);
          if (files.length + chosen.length > 5) {
            toast.error('Maximum 5 files allowed');
            return;
          }
          setFiles((prev) => [...prev, ...chosen]);
          e.target.value = '';
        }}
      />
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mb: 1 }}>
        <Button
          size="small"
          startIcon={<AttachIcon />}
          onClick={() => fileInputRef.current?.click()}
          variant="outlined"
          sx={{ borderRadius: 2 }}
        >
          Add Files ({files.length}/5)
        </Button>
      </Box>

      {files.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1 }}>
          {files.map((f, i) => (
            <Chip
              key={i}
              label={f.name}
              size="small"
              onDelete={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
              icon={IMAGE_EXTS.has(f.name.slice(f.name.lastIndexOf('.')).toLowerCase()) ? <ImageIcon /> : <DocIcon />}
            />
          ))}
        </Box>
      )}

      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
        <TextField
          size="small"
          placeholder="https://..."
          value={linkInput}
          onChange={(e) => setLinkInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddLink(); } }}
          sx={{ flex: 1, '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
          InputProps={{ startAdornment: <LinkIcon sx={{ mr: 0.5, fontSize: 18, color: 'text.disabled' }} /> }}
        />
        <Button size="small" onClick={handleAddLink} variant="outlined" sx={{ borderRadius: 2, whiteSpace: 'nowrap' }}>
          Add Link
        </Button>
      </Box>

      {links.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
          {links.map((l, i) => (
            <Chip
              key={i}
              label={l.length > 35 ? l.slice(0, 35) + '...' : l}
              size="small"
              icon={<LinkIcon />}
              onDelete={() => setLinks((prev) => prev.filter((_, idx) => idx !== i))}
              color="primary"
              variant="outlined"
            />
          ))}
        </Box>
      )}
    </Box>
  );
};

export default AttachmentPicker;
