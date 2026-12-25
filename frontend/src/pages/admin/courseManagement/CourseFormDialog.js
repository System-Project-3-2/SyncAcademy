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
} from '@mui/material';
import { School as CourseIcon, Close as CloseIcon, Save as SaveIcon } from '@mui/icons-material';

// Semester options
export const SEMESTERS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

// Course Form Dialog
export const CourseFormDialog = ({ open, course, onClose, onSave }) => {
  const [formData, setFormData] = useState({
    courseNo: '',
    courseTitle: '',
    description: '',
    department: '',
    semester: '',
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (course) {
      setFormData({
        courseNo: course.courseNo || '',
        courseTitle: course.courseTitle || '',
        description: course.description || '',
        department: course.department || '',
        semester: course.semester || '',
      });
    } else {
      setFormData({
        courseNo: '',
        courseTitle: '',
        description: '',
        department: '',
        semester: '',
      });
    }
  }, [course, open]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await onSave(formData, course?._id);
      onClose();
    } catch (error) {
      console.error('Error saving course:', error);
    } finally {
      setLoading(false);
    }
  };

  const isValid = formData.courseNo.trim() && formData.courseTitle.trim();

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{ sx: { borderRadius: 3 } }}
    >
      <DialogTitle sx={{ pb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
        <CourseIcon color="primary" />
        {course ? 'Edit Course' : 'Add New Course'}
        <IconButton onClick={onClose} sx={{ ml: 'auto' }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <TextField
            fullWidth
            label="Course Number *"
            name="courseNo"
            value={formData.courseNo}
            onChange={handleChange}
            placeholder="e.g., CS101"
            disabled={!!course}
          />
          <TextField
            fullWidth
            label="Course Title *"
            name="courseTitle"
            value={formData.courseTitle}
            onChange={handleChange}
            placeholder="e.g., Introduction to Computer Science"
          />
          <TextField
            fullWidth
            label="Description"
            name="description"
            value={formData.description}
            onChange={handleChange}
            multiline
            rows={3}
            placeholder="Brief course description..."
          />
          <TextField
            fullWidth
            label="Department"
            name="department"
            value={formData.department}
            onChange={handleChange}
            placeholder="e.g., Computer Science"
          />
          <FormControl fullWidth>
            <InputLabel>Semester</InputLabel>
            <Select
              name="semester"
              value={formData.semester}
              label="Semester"
              onChange={handleChange}
            >
              <MenuItem value="">None</MenuItem>
              {SEMESTERS.map((sem) => (
                <MenuItem key={sem} value={sem}>{sem}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
      </DialogContent>
      <DialogActions sx={{ p: 2.5, pt: 1 }}>
        <Button onClick={onClose} sx={{ borderRadius: 2 }}>Cancel</Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={loading || !isValid}
          startIcon={<SaveIcon />}
          sx={{ borderRadius: 2 }}
        >
          {loading ? 'Saving...' : course ? 'Save Changes' : 'Create Course'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
