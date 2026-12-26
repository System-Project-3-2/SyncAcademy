// SPDX-License-Identifier: MIT
/**
 * Materials Page
 * Role-based materials display with CRUD operations
 * - Student: Read-only access to all materials
 * - Teacher: CRUD on own materials only
 * - Admin: CRUD on all materials
 */
import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
  alpha,
  Snackbar,
  Alert,
  useTheme,
} from '@mui/material';
import {
  Search as SearchIcon,
  Delete as DeleteIcon,
  FilterList as FilterIcon,
  School as CourseIcon,
  CloudUpload as UploadIcon,
  Clear as ClearIcon,
  LibraryBooks as LibraryIcon,
  Visibility as ViewIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import { PageHeader, EmptyState, PaginationControl } from '../../components';
import { materialService } from '../../services';
import { useAuth } from '../../hooks';
import { useNavigate } from 'react-router-dom';
import CourseGroup from './materials/CourseGroup';
import EditMaterialDialog from './materials/EditMaterialDialog';
import MaterialTagsDialog from './materials/MaterialTagsDialog';
import MaterialsSkeleton from './materials/MaterialsSkeleton';

// Main Materials Component
const Materials = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [materials, setMaterials] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterCourse, setFilterCourse] = useState('');
  const [expandedCourse, setExpandedCourse] = useState(null);
  const [deleteDialog, setDeleteDialog] = useState({ open: false, material: null });
  const [editDialog, setEditDialog] = useState({ open: false, material: null });
  const [previewDialog, setPreviewDialog] = useState({ open: false, material: null });
  const [tagsDialog, setTagsDialog] = useState({ open: false, material: null });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  // Pagination state
  const [page, setPage] = useState(1);
  const [pageLimit, setPageLimit] = useState(20);
  const [totalMaterials, setTotalMaterials] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const userRole = user?.role;
  const currentUserId = user?.id || user?._id;

  const fetchMaterials = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await materialService.getAllMaterials({
        page,
        limit: pageLimit,
        sort: '-createdAt',
      });
      // Handle both paginated and non-paginated API responses
      if (data && data.data) {
        setMaterials(data.data);
        setTotalMaterials(data.pagination?.total || data.data.length);
        setTotalPages(data.pagination?.pages || 1);
      } else {
        // Non-paginated (array) response
        const arr = Array.isArray(data) ? data : [];
        setMaterials(arr);
        setTotalMaterials(arr.length);
        setTotalPages(1);
      }
      // Expand first course by default
      const matArr = data?.data || (Array.isArray(data) ? data : []);
      if (matArr.length > 0) {
        const courses = [...new Set(matArr.map((m) => m.courseNo))];
        setExpandedCourse(courses[0]);
      }
    } catch (error) {
      console.error('Error fetching materials:', error);
      setSnackbar({
        open: true,
        message: 'Failed to load materials. Please try again.',
        severity: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  }, [page, pageLimit]);

  useEffect(() => {
    fetchMaterials();
  }, [fetchMaterials]);

  // Get unique types and courses for filters
  const { types, courses } = useMemo(() => {
    const typesSet = new Set(materials.map((m) => m.type));
    const coursesSet = new Set(materials.map((m) => m.courseNo));
    return {
      types: [...typesSet].sort(),
      courses: [...coursesSet].sort(),
    };
  }, [materials]);

  // Filter materials
  const filteredMaterials = useMemo(() => {
    return materials.filter((material) => {
      const matchesSearch =
        !searchQuery ||
        material.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        material.courseTitle?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        material.courseNo?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        material.type?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        material.uploadedBy?.name?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesType = !filterType || material.type === filterType;
      const matchesCourse = !filterCourse || material.courseNo === filterCourse;

      return matchesSearch && matchesType && matchesCourse;
    });
  }, [materials, searchQuery, filterType, filterCourse]);

  // Group materials by course
  const groupedMaterials = useMemo(() => {
    const groups = {};
    filteredMaterials.forEach((material) => {
      const key = material.courseNo;
      if (!groups[key]) {
        groups[key] = {
          courseNo: material.courseNo,
          courseTitle: material.courseTitle,
          materials: [],
        };
      }
      groups[key].materials.push(material);
    });
    return Object.values(groups).sort((a, b) => a.courseNo.localeCompare(b.courseNo));
  }, [filteredMaterials]);

  const handleDownload = async (material) => {
    try {
      const response = await fetch(material.fileUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      // Use originalFileName if available, then derive from URL, finally fallback
      const fileName = material.originalFileName
        || decodeURIComponent(new URL(material.fileUrl).pathname.split('/').pop())
        || `${material.courseTitle || 'material'}`;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download failed:', error);
      // Fallback: open in new tab
      window.open(material.fileUrl, '_blank');
    }
  };

  const handleView = (material) => {
    setPreviewDialog({ open: true, material });
  };

  const handleViewTags = (material) => {
    setTagsDialog({ open: true, material });
  };

  const getPreviewUrl = (fileUrl) => {
    if (!fileUrl) return '';
    if (materialService.isLocalFile(fileUrl)) {
      // Google can't reach it. Browsers can show PDFs themselves, but not Office files.
      return /\.pdf$/i.test(fileUrl) ? fileUrl : '';
    }
    // Use Google Docs Viewer for all document types (PDF, DOCX, PPTX, etc.)
    // This provides reliable cross-browser preview without download issues
    return `https://docs.google.com/gview?url=${encodeURIComponent(fileUrl)}&embedded=true`;
  };

  const handleDeleteClick = (material) => {
    setDeleteDialog({ open: true, material });
  };

  const handleDeleteConfirm = async () => {
    const { material } = deleteDialog;
    if (!material) return;

    try {
      await materialService.deleteMaterial(material._id);
      setMaterials((prev) => prev.filter((m) => m._id !== material._id));
      setSnackbar({
        open: true,
        message: 'Material deleted successfully!',
        severity: 'success',
      });
    } catch (error) {
      console.error('Error deleting material:', error);
      setSnackbar({
        open: true,
        message: error.response?.data?.message || 'Failed to delete material.',
        severity: 'error',
      });
    } finally {
      setDeleteDialog({ open: false, material: null });
    }
  };

  const handleEditClick = (material) => {
    setEditDialog({ open: true, material });
  };

  const handleEditSave = async (materialId, data) => {
    try {
      const updated = await materialService.updateMaterial(materialId, data);
      setMaterials((prev) =>
        prev.map((m) => (m._id === materialId ? { ...m, ...updated } : m))
      );
      setSnackbar({
        open: true,
        message: 'Material updated successfully!',
        severity: 'success',
      });
    } catch (error) {
      console.error('Error updating material:', error);
      setSnackbar({
        open: true,
        message: error.response?.data?.message || 'Failed to update material.',
        severity: 'error',
      });
      throw error;
    }
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setFilterType('');
    setFilterCourse('');
  };

  const hasActiveFilters = searchQuery || filterType || filterCourse;
  const canUpload = userRole === 'admin' || userRole === 'teacher';

  // Get page title based on role
  const getPageTitle = () => {
    if (userRole === 'teacher') return 'My Materials';
    return 'All Materials';
  };

  const getPageSubtitle = () => {
    if (userRole === 'teacher') {
      return `Manage your uploaded educational materials • ${materials.length} material${materials.length !== 1 ? 's' : ''}`;
    }
    if (userRole === 'student') {
      return `Browse all available educational materials • ${materials.length} material${materials.length !== 1 ? 's' : ''}`;
    }
    return `Manage all educational materials • ${materials.length} material${materials.length !== 1 ? 's' : ''}`;
  };

  if (isLoading) {
    return (
      <Box>
        <PageHeader
          title={getPageTitle()}
          subtitle="Loading materials..."
        />
        <MaterialsSkeleton />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title={getPageTitle()}
        subtitle={getPageSubtitle()}
        actions={
          canUpload && (
            <Button
              variant="contained"
              startIcon={<UploadIcon />}
              onClick={() => navigate(`/${userRole}/materials/upload`)}
              sx={{
                borderRadius: 2,
                px: 3,
                py: 1,
                textTransform: 'none',
                fontWeight: 600,
              }}
            >
              Upload Material
            </Button>
          )
        }
      />

      {/* Filters Section */}
      <Paper
        elevation={0}
        sx={{
          p: 3,
          mb: 4,
          borderRadius: 3,
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: theme.palette.mode === 'dark'
            ? alpha(theme.palette.background.paper, 1)
            : alpha(theme.palette.background.paper, 0.8),
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, color: 'text.primary' }}>
          <FilterIcon color="primary" />
          <Typography variant="subtitle1" fontWeight={600} color="text.primary">
            Filter Materials
          </Typography>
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
              placeholder="Search by title, course, type, or uploader..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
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
              sx={{
                '& .MuiOutlinedInput-root': {
                  borderRadius: 2,
                },
              }}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <FormControl fullWidth>
              <InputLabel>Filter by Course</InputLabel>
              <Select
                value={filterCourse}
                label="Filter by Course"
                onChange={(e) => setFilterCourse(e.target.value)}
                sx={{ borderRadius: 2 }}
              >
                <MenuItem value="">All Courses</MenuItem>
                {courses.map((course) => (
                  <MenuItem key={course} value={course}>
                    {course}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <FormControl fullWidth>
              <InputLabel>Filter by Type</InputLabel>
              <Select
                value={filterType}
                label="Filter by Type"
                onChange={(e) => setFilterType(e.target.value)}
                sx={{ borderRadius: 2 }}
              >
                <MenuItem value="">All Types</MenuItem>
                {types.map((type) => (
                  <MenuItem key={type} value={type}>
                    {type}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Paper>

      {/* Stats Cards */}
      <Grid container spacing={2} sx={{ mb: 4 }}>
        <Grid item xs={6} sm={3}>
          <Paper
            elevation={0}
            sx={{
              p: 2.5,
              borderRadius: 3,
              border: '1px solid',
              borderColor: 'divider',
              textAlign: 'center',
              background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.08)} 0%, ${alpha(theme.palette.primary.main, 0.02)} 100%)`,
            }}
          >
            <Typography variant="h4" fontWeight={700} color="primary.main">
              {materials.length}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Total Materials
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Paper
            elevation={0}
            sx={{
              p: 2.5,
              borderRadius: 3,
              border: '1px solid',
              borderColor: 'divider',
              textAlign: 'center',
              background: `linear-gradient(135deg, ${alpha(theme.palette.success.main, 0.08)} 0%, ${alpha(theme.palette.success.main, 0.02)} 100%)`,
            }}
          >
            <Typography variant="h4" fontWeight={700} color="success.main">
              {courses.length}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Courses
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Paper
            elevation={0}
            sx={{
              p: 2.5,
              borderRadius: 3,
              border: '1px solid',
              borderColor: 'divider',
              textAlign: 'center',
              background: `linear-gradient(135deg, ${alpha(theme.palette.warning.main, 0.08)} 0%, ${alpha(theme.palette.warning.main, 0.02)} 100%)`,
            }}
          >
            <Typography variant="h4" fontWeight={700} color="warning.main">
              {types.length}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Types
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Paper
            elevation={0}
            sx={{
              p: 2.5,
              borderRadius: 3,
              border: '1px solid',
              borderColor: 'divider',
              textAlign: 'center',
              background: `linear-gradient(135deg, ${alpha(theme.palette.info.main, 0.08)} 0%, ${alpha(theme.palette.info.main, 0.02)} 100%)`,
            }}
          >
            <Typography variant="h4" fontWeight={700} color="info.main">
              {filteredMaterials.length}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Showing
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      {/* Materials List */}
      {filteredMaterials.length === 0 ? (
        <EmptyState
          icon={<LibraryIcon sx={{ fontSize: 64 }} />}
          title={hasActiveFilters ? 'No materials match your filters' : 'No materials yet'}
          description={
            hasActiveFilters
              ? 'Try adjusting your search or filter criteria'
              : canUpload 
                ? 'Start by uploading your first educational material'
                : 'No materials have been uploaded yet'
          }
          actionLabel={
            hasActiveFilters ? 'Clear Filters' : canUpload ? 'Upload Material' : null
          }
          onAction={
            hasActiveFilters
              ? handleClearFilters
              : canUpload
              ? () => navigate(`/${userRole}/materials/upload`)
              : null
          }
        />
      ) : (
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, color: 'text.primary' }}>
            <CourseIcon color="primary" />
            <Typography variant="h6" fontWeight={600} color="text.primary">
              Materials by Course
            </Typography>
          </Box>
          {groupedMaterials.map((group) => (
            <CourseGroup
              key={group.courseNo}
              courseNo={group.courseNo}
              courseTitle={group.courseTitle}
              materials={group.materials}
              expandedCourse={expandedCourse}
              onExpand={setExpandedCourse}
              userRole={userRole}
              currentUserId={currentUserId}
              onDelete={handleDeleteClick}
              onEdit={handleEditClick}
              onDownload={handleDownload}
              onView={handleView}
              onViewTags={handleViewTags}
            />
          ))}
          {/* Pagination */}
          {totalPages > 1 && (
            <PaginationControl
              page={page}
              totalPages={totalPages}
              total={totalMaterials}
              limit={pageLimit}
              onPageChange={(newPage) => setPage(newPage)}
              onLimitChange={(newLimit) => {
                setPageLimit(newLimit);
                setPage(1);
              }}
            />
          )}
        </Box>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteDialog.open}
        onClose={() => setDeleteDialog({ open: false, material: null })}
        PaperProps={{
          sx: { borderRadius: 3, maxWidth: 400 },
        }}
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <DeleteIcon color="error" />
            Delete Material
          </Box>
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete{' '}
            <strong>"{deleteDialog.material?.title || deleteDialog.material?.courseTitle}"</strong>? This action cannot
            be undone and will also remove all associated data.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ p: 2, pt: 1 }}>
          <Button
            onClick={() => setDeleteDialog({ open: false, material: null })}
            sx={{ borderRadius: 2 }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleDeleteConfirm}
            sx={{ borderRadius: 2 }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Dialog */}
      <EditMaterialDialog
        open={editDialog.open}
        material={editDialog.material}
        onClose={() => setEditDialog({ open: false, material: null })}
        onSave={handleEditSave}
      />

      <MaterialTagsDialog
        open={tagsDialog.open}
        material={tagsDialog.material}
        onClose={() => setTagsDialog({ open: false, material: null })}
        canReview={userRole === 'admin' || (userRole === 'teacher' && tagsDialog.material?.uploadedBy?._id === currentUserId)}
        onReviewed={fetchMaterials}
      />

      {/* Preview Dialog */}
      <Dialog
        open={previewDialog.open}
        onClose={() => setPreviewDialog({ open: false, material: null })}
        fullScreen
        PaperProps={{ sx: { bgcolor: 'background.default' } }}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 1.5, px: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
            <ViewIcon color="info" />
            <Typography variant="h6" noWrap fontWeight={600}>
              {previewDialog.material?.title || previewDialog.material?.courseTitle || 'Preview'}
            </Typography>
          </Box>
          <IconButton onClick={() => setPreviewDialog({ open: false, material: null })}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ p: 0, display: 'flex', flexDirection: 'column' }}>
          {previewDialog.material && !getPreviewUrl(previewDialog.material.fileUrl) && (
            <Box sx={{ m: 'auto', textAlign: 'center' }}>
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                This file type can't be shown here. Download it to open it.
              </Typography>
              <Button variant="contained" onClick={() => handleDownload(previewDialog.material)}>
                Download
              </Button>
            </Box>
          )}
          {previewDialog.material && getPreviewUrl(previewDialog.material.fileUrl) && (
            <iframe
              src={getPreviewUrl(previewDialog.material.fileUrl)}
              title="Material Preview"
              style={{ width: '100%', flex: 1, border: 'none', minHeight: '80vh' }}
              allow="autoplay"
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Snackbar for notifications */}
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

export default Materials;
