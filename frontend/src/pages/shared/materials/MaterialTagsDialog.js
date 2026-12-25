// SPDX-License-Identifier: MIT
import React from 'react';
import {
  Box,
  Typography,
  Chip,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
} from '@mui/material';
import { LocalOffer as TagsIcon, Close as CloseIcon } from '@mui/icons-material';

const MaterialTagsDialog = ({ open, material, onClose }) => {
  const tags = Array.isArray(material?.topicTags) ? material.topicTags : [];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{ sx: { borderRadius: 3 } }}
    >
      <DialogTitle sx={{ pb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
        <TagsIcon color="secondary" />
        Material Tags
        <IconButton onClick={onClose} sx={{ ml: 'auto' }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 1, mb: 1.5 }}>
          <Typography variant="subtitle2" fontWeight={700} noWrap title={material?.title || material?.courseTitle || ''}>
            {material?.title || material?.courseTitle || 'Untitled material'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {material?.courseNo || ''} {material?.courseTitle ? `• ${material.courseTitle}` : ''}
          </Typography>
        </Box>

        {tags.length === 0 ? (
          <Alert severity="info" sx={{ borderRadius: 2 }}>
            No tags added for this material yet.
          </Alert>
        ) : (
          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              {tags.length} tag{tags.length === 1 ? '' : 's'}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {tags.map((tag, index) => {
                const topicLabel = tag?.topicId || tag?.topic || 'topic';
                return (
                  <Chip
                    key={`${topicLabel}-${index}`}
                    label={topicLabel}
                    variant="outlined"
                    size="small"
                    sx={{ borderRadius: 1.5 }}
                  />
                );
              })}
            </Box>
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2.5, pt: 1 }}>
        <Button onClick={onClose} variant="contained" sx={{ borderRadius: 2 }}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default MaterialTagsDialog;
