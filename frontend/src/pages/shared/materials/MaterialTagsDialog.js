// SPDX-License-Identifier: MIT
import React, { useState } from 'react';
import {
  Box,
  Typography,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
} from '@mui/material';
import toast from 'react-hot-toast';
import TopicChips from '../../../components/common/TopicChips';
import topicTagService from '../../../services/topicTagService';
import { LocalOffer as TagsIcon, Close as CloseIcon } from '@mui/icons-material';

// Tags that a teacher chose have this confidence too
const CONFIRMED_CONFIDENCE = 0.9;

const MaterialTagsDialog = ({ open, material, onClose, canReview = false, onReviewed }) => {
  const [saving, setSaving] = useState(false);
  const tags = Array.isArray(material?.topicTags) ? material.topicTags : [];
  const needsReview = canReview && tags.some((tag) => tag.source === 'auto');

  const confirmTags = async () => {
    try {
      setSaving(true);
      await topicTagService.setMaterialTags(
        material._id,
        tags.map(({ topicId, subtopicId, confidence }) => ({
          topicId,
          subtopicId,
          confidence: Math.max(CONFIRMED_CONFIDENCE, confidence || 0),
        }))
      );
      toast.success('Topics confirmed');
      onReviewed?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to confirm topics');
    } finally {
      setSaving(false);
    }
  };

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
            No tags added for this material yet.{canReview && ' Edit the material to add topics, so it can be recommended.'}
          </Alert>
        ) : (
          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              {tags.length} tag{tags.length === 1 ? '' : 's'}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <TopicChips tags={tags} />
            </Box>
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2.5, pt: 1 }}>
        {needsReview && (
          <Typography variant="caption" color="text.secondary" sx={{ mr: 'auto' }}>
            Wrong topics? Change them with Edit.
          </Typography>
        )}
        {needsReview && (
          <Button onClick={confirmTags} disabled={saving} variant="outlined" sx={{ borderRadius: 2 }}>
            {saving ? 'Saving...' : 'Confirm topics'}
          </Button>
        )}
        <Button onClick={onClose} variant="contained" sx={{ borderRadius: 2 }}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default MaterialTagsDialog;
