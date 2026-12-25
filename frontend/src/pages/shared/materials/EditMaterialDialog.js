// SPDX-License-Identifier: MIT
import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  IconButton,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Autocomplete,
} from '@mui/material';
import { Edit as EditIcon, Close as CloseIcon, Save as SaveIcon } from '@mui/icons-material';
import { MATERIAL_TYPES } from '../../../constants/materialTypes';

// Edit Dialog Component
const EditMaterialDialog = ({ open, material, onClose, onSave }) => {
  const [formData, setFormData] = useState({
    title: '',
    courseTitle: '',
    courseNo: '',
    type: '',
    topicTags: [],
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (material) {
      setFormData({
        title: material.title || '',
        courseTitle: material.courseTitle || '',
        courseNo: material.courseNo || '',
        type: material.type || '',
        topicTags: Array.isArray(material.topicTags)
          ? [...new Set(material.topicTags.map((tag) => String(tag?.topicId || '').trim()).filter(Boolean))]
          : [],
      });
    }
  }, [material]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await onSave(material._id, formData);
      onClose();
    } catch (error) {
      console.error('Error updating material:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleTopicTagsChange = (_, value) => {
    const normalized = [...new Set((Array.isArray(value) ? value : [])
      .map((item) => String(item || '').trim())
      .filter(Boolean))];
    setFormData((prev) => ({ ...prev, topicTags: normalized }));
  };

  return (
    <Dialog 
      open={open} 
      onClose={onClose} 
      maxWidth="sm" 
      fullWidth
      PaperProps={{
        sx: { borderRadius: 3 }
      }}
    >
      <DialogTitle sx={{ pb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
        <EditIcon color="primary" />
        Edit Material
        <IconButton
          onClick={onClose}
          sx={{ ml: 'auto' }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <TextField
            fullWidth
            label="Material Title"
            name="title"
            value={formData.title}
            onChange={handleChange}
            variant="outlined"
            placeholder="e.g., Lecture 3 - Sorting Algorithms"
          />
          <TextField
            fullWidth
            label="Course Title"
            name="courseTitle"
            value={formData.courseTitle}
            onChange={handleChange}
            variant="outlined"
          />
          <TextField
            fullWidth
            label="Course Number"
            name="courseNo"
            value={formData.courseNo}
            onChange={handleChange}
            variant="outlined"
          />
          <FormControl fullWidth>
            <InputLabel>Material Type</InputLabel>
            <Select
              name="type"
              value={formData.type}
              label="Material Type"
              onChange={handleChange}
            >
              {MATERIAL_TYPES.map((t) => (
                <MenuItem key={t} value={t}>{t}</MenuItem>
              ))}
            </Select>
          </FormControl>

          <Autocomplete
            multiple
            freeSolo
            options={[]}
            value={formData.topicTags}
            onChange={handleTopicTagsChange}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Topic Tags"
                placeholder="Add tags and press Enter"
                helperText="These tags will be updated for recommendation and retrieval."
              />
            )}
          />
        </Box>
      </DialogContent>
      <DialogActions sx={{ p: 2.5, pt: 1 }}>
        <Button onClick={onClose} sx={{ borderRadius: 2 }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={loading}
          startIcon={<SaveIcon />}
          sx={{ borderRadius: 2 }}
        >
          {loading ? 'Saving...' : 'Save Changes'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default EditMaterialDialog;
