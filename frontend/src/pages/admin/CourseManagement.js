// SPDX-License-Identifier: MIT
/**
 * Course Management Page
 * CRUD interface for managing courses (Admin/Teacher)
 */
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Grid,
  Button,
  IconButton,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Paper,
  Snackbar,
  Alert,
} from '@mui/material';
import {
  Search as SearchIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
  School as CourseIcon,
  FilterList as FilterIcon,
  Clear as ClearIcon,
} from '@mui/icons-material';
import { PageHeader, EmptyState, PaginationControl } from '../../components';
import { courseService } from '../../services';
import { useAuth } from '../../hooks';
import { CourseFormDialog, SEMESTERS } from './courseManagement/CourseFormDialog';
import CourseCard from './courseManagement/CourseCard';
import CoursesSkeleton from './courseManagement/CoursesSkeleton';

// Main Course Management Component
const CourseManagement = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [courses, setCourses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('');
  const [filterSemester, setFilterSemester] = useState('');
  const [formDialog, setFormDialog] = useState({ open: false, course: null });
  const [deleteDialog, setDeleteDialog] = useState({ open: false, course: null });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, pages: 1 });
  const [departments, setDepartments] = useState([]);

  const userRole = user?.role;
  const canCreate = userRole === 'admin' || userRole === 'teacher';
  const canEdit = userRole === 'admin' || userRole === 'teacher';
  const canDelete = userRole === 'admin';

  // The filters in use. The fields above only count once "Search" is pressed.
  const [appliedFilters, setAppliedFilters] = useState({});
  const { page, limit } = pagination;

  const fetchCourses = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await courseService.getAllCourses({ page, limit, ...appliedFilters });
      
      if (data.pagination) {
        setCourses(data.data);
        setPagination((prev) => ({ ...prev, ...data.pagination }));
      } else {
        setCourses(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error('Error fetching courses:', error);
      setSnackbar({
        open: true,
        message: 'Failed to load courses.',
        severity: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  }, [page, limit, appliedFilters]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  useEffect(() => {
    fetchDepartments();
  }, []);

  const fetchDepartments = async () => {
    try {
      const data = await courseService.getDepartments();
      setDepartments(data);
    } catch (error) {
      console.error('Error fetching departments:', error);
    }
  };

  const handleSearch = () => {
    setPagination((prev) => ({ ...prev, page: 1 }));
    setAppliedFilters({
      ...(searchQuery && { search: searchQuery }),
      ...(filterDepartment && { department: filterDepartment }),
      ...(filterSemester && { semester: filterSemester }),
    });
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') handleSearch();
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setFilterDepartment('');
    setFilterSemester('');
    setPagination((prev) => ({ ...prev, page: 1 }));
    setAppliedFilters({});
  };

  const handleSaveCourse = async (formData, courseId) => {
    try {
      if (courseId) {
        await courseService.updateCourse(courseId, formData);
        setSnackbar({ open: true, message: 'Course updated successfully!', severity: 'success' });
      } else {
        await courseService.createCourse(formData);
        setSnackbar({ open: true, message: 'Course created successfully!', severity: 'success' });
      }
      fetchCourses();
    } catch (error) {
      const msg = error.response?.data?.message || 'Failed to save course.';
      setSnackbar({ open: true, message: msg, severity: 'error' });
      throw error;
    }
  };

  const handleDeleteConfirm = async () => {
    const { course } = deleteDialog;
    if (!course) return;

    try {
      await courseService.deleteCourse(course._id);
      setSnackbar({ open: true, message: 'Course deleted successfully!', severity: 'success' });
      fetchCourses();
    } catch (error) {
      const msg = error.response?.data?.message || 'Failed to delete course.';
      setSnackbar({ open: true, message: msg, severity: 'error' });
    } finally {
      setDeleteDialog({ open: false, course: null });
    }
  };

  const hasActiveFilters = searchQuery || filterDepartment || filterSemester;

  if (isLoading && courses.length === 0) {
    return (
      <Box>
        <PageHeader title="Course Management" subtitle="Loading courses..." />
        <CoursesSkeleton />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Course Management"
        subtitle={`Manage courses • ${pagination.total || courses.length} course${(pagination.total || courses.length) !== 1 ? 's' : ''}`}
        actions={
          canCreate && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setFormDialog({ open: true, course: null })}
              sx={{ borderRadius: 2, px: 3, py: 1, textTransform: 'none', fontWeight: 600 }}
            >
              Add Course
            </Button>
          )
        }
      />

      {/* Filters */}
      <Paper
        elevation={0}
        sx={{
          p: 3,
          mb: 4,
          borderRadius: 3,
          border: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <FilterIcon color="primary" />
          <Typography variant="subtitle1" fontWeight={600}>Filter Courses</Typography>
          {hasActiveFilters && (
            <Button
              size="small"
              color="error"
              startIcon={<ClearIcon />}
              onClick={handleClearFilters}
              sx={{ ml: 'auto', textTransform: 'none' }}
            >
              Clear All
            </Button>
          )}
        </Box>
        <Grid container spacing={2}>
          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              placeholder="Search courses..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyPress={handleKeyPress}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon color="action" />
                  </InputAdornment>
                ),
                endAdornment: searchQuery && (
                  <InputAdornment position="end">
                    <IconButton size="small" onClick={() => setSearchQuery('')}>
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth>
              <InputLabel>Department</InputLabel>
              <Select
                value={filterDepartment}
                label="Department"
                onChange={(e) => setFilterDepartment(e.target.value)}
                sx={{ borderRadius: 2 }}
              >
                <MenuItem value="">All Departments</MenuItem>
                {departments.map((dept) => (
                  <MenuItem key={dept} value={dept}>{dept}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth>
              <InputLabel>Semester</InputLabel>
              <Select
                value={filterSemester}
                label="Semester"
                onChange={(e) => setFilterSemester(e.target.value)}
                sx={{ borderRadius: 2 }}
              >
                <MenuItem value="">All Semesters</MenuItem>
                {SEMESTERS.map((sem) => (
                  <MenuItem key={sem} value={sem}>{sem}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={2}>
            <Button
              fullWidth
              variant="contained"
              onClick={handleSearch}
              startIcon={<SearchIcon />}
              sx={{ borderRadius: 2, height: 56 }}
            >
              Search
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {/* Course List */}
      {courses.length === 0 ? (
        <EmptyState
          icon={<CourseIcon sx={{ fontSize: 64 }} />}
          title={hasActiveFilters ? 'No courses match your filters' : 'No courses yet'}
          description={
            hasActiveFilters
              ? 'Try adjusting your search or filter criteria'
              : canCreate
              ? 'Start by adding your first course'
              : 'No courses have been created yet'
          }
          actionLabel={hasActiveFilters ? 'Clear Filters' : canCreate ? 'Add Course' : null}
          onAction={
            hasActiveFilters
              ? handleClearFilters
              : canCreate
              ? () => setFormDialog({ open: true, course: null })
              : null
          }
        />
      ) : (
        <>
          <Grid container spacing={2}>
            {courses.map((course) => (
              <Grid item xs={12} sm={6} md={4} key={course._id}>
                <CourseCard
                  course={course}
                  canEdit={canEdit}
                  canDelete={canDelete}
                  onEdit={(c) => setFormDialog({ open: true, course: c })}
                  onDelete={(c) => setDeleteDialog({ open: true, course: c })}
                  onViewStudents={(c) => navigate(`/${userRole}/courses/${c._id}/students`)}
                  onViewStream={(c) => navigate(`/${userRole}/courses/${c._id}/stream`)}
                  onInvite={user?.role === 'teacher' && course.createdBy?._id === user._id ? (c) => navigate(`/teacher/invitations?courseId=${c._id}`) : undefined}
                />
              </Grid>
            ))}
          </Grid>

          {pagination.pages > 1 && (
            <PaginationControl
              page={pagination.page}
              totalPages={pagination.pages}
              total={pagination.total}
              limit={pagination.limit}
              onPageChange={(newPage) => setPagination((prev) => ({ ...prev, page: newPage }))}
              onLimitChange={(newLimit) =>
                setPagination((prev) => ({ ...prev, limit: newLimit, page: 1 }))
              }
            />
          )}
        </>
      )}

      {/* Course Form Dialog */}
      <CourseFormDialog
        open={formDialog.open}
        course={formDialog.course}
        onClose={() => setFormDialog({ open: false, course: null })}
        onSave={handleSaveCourse}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteDialog.open}
        onClose={() => setDeleteDialog({ open: false, course: null })}
        PaperProps={{ sx: { borderRadius: 3, maxWidth: 400 } }}
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <DeleteIcon color="error" />
            Delete Course
          </Box>
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete{' '}
            <strong>"{deleteDialog.course?.courseTitle}"</strong> ({deleteDialog.course?.courseNo})?
            This action cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ p: 2, pt: 1 }}>
          <Button onClick={() => setDeleteDialog({ open: false, course: null })} sx={{ borderRadius: 2 }}>
            Cancel
          </Button>
          <Button variant="contained" color="error" onClick={handleDeleteConfirm} sx={{ borderRadius: 2 }}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
          severity={snackbar.severity}
          sx={{ borderRadius: 2 }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default CourseManagement;
