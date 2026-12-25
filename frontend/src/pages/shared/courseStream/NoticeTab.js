// SPDX-License-Identifier: MIT
import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Typography,
  Button,
  Paper,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Fade,
} from '@mui/material';
import { Campaign as NoticeIcon, Delete as DeleteIcon, Add as AddIcon } from '@mui/icons-material';
import toast from 'react-hot-toast';
import { announcementService } from '../../../services';
import { LoadingSpinner } from '../../../components';
import AnnouncementCard from './AnnouncementCard';
import NewNoticeForm from './NewNoticeForm';

// =============================================================================
// NOTICE TAB
// =============================================================================

const NoticeTab = ({ courseId, course, currentUserId, currentUserRole }) => {
  const [announcements, setAnnouncements] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ pages: 1 });
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState({ open: false, announcementId: null });
  const [isDeleting, setIsDeleting] = useState(false);

  const isTeacher = currentUserRole === 'teacher';
  const isAdmin = currentUserRole === 'admin';
  const canPost = isTeacher || isAdmin;
  const courseTeacherId = course?.createdBy?._id;

  const fetchNotices = useCallback(async (pageNum = 1, append = false) => {
    try {
      const data = await announcementService.getAnnouncementsByCourse(courseId, { page: pageNum, limit: 10 });
      setAnnouncements((prev) => append ? [...prev, ...data.announcements] : data.announcements);
      setPagination(data.pagination);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to load notices');
    } finally { setIsLoading(false); setIsLoadingMore(false); }
  }, [courseId]);

  useEffect(() => { fetchNotices(1); }, [fetchNotices]);

  const handleLoadMore = async () => {
    const next = page + 1;
    setPage(next);
    setIsLoadingMore(true);
    await fetchNotices(next, true);
  };

  const handleDeleteConfirm = async () => {
    setIsDeleting(true);
    try {
      await announcementService.deleteAnnouncement(deleteDialog.announcementId);
      setAnnouncements((prev) => prev.filter((a) => a._id !== deleteDialog.announcementId));
      toast.success('Notice deleted');
    } catch { toast.error('Failed to delete notice'); }
    finally { setIsDeleting(false); setDeleteDialog({ open: false, announcementId: null }); }
  };

  const handlePinToggle = (id, isPinned) => {
    setAnnouncements((prev) => {
      const updated = prev.map((a) => a._id === id ? { ...a, isPinned } : a);
      return [...updated].sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
    });
  };

  if (isLoading) return <LoadingSpinner message="Loading notices..." />;

  return (
    <Box>
      {canPost && (
        <NewNoticeForm courseId={courseId} onCreated={(n) => setAnnouncements((prev) => [n, ...prev])} />
      )}

      {announcements.length === 0 ? (
        <Paper elevation={0} sx={{ p: 5, textAlign: 'center', borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
          <NoticeIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 2 }} />
          <Typography variant="h6" color="text.secondary" gutterBottom>No notices yet</Typography>
          <Typography variant="body2" color="text.disabled">
            {canPost ? 'Post the first notice to get started!' : "Your teacher hasn't posted any notices yet."}
          </Typography>
        </Paper>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {announcements.map((a) => (
            <Fade in key={a._id}>
              <div>
                <AnnouncementCard
                  announcement={a}
                  currentUserId={currentUserId}
                  currentUserRole={currentUserRole}
                  courseTeacherId={courseTeacherId}
                  onUpdate={(updated) => setAnnouncements((prev) => prev.map((x) => x._id === updated._id ? updated : x))}
                  onDelete={(id) => setDeleteDialog({ open: true, announcementId: id })}
                  onPin={handlePinToggle}
                  onCommentUpdated={(updated) => setAnnouncements((prev) => prev.map((x) => x._id === updated._id ? updated : x))}
                />
              </div>
            </Fade>
          ))}

          {page < pagination.pages && (
            <Box sx={{ textAlign: 'center', mt: 1 }}>
              <Button variant="outlined" onClick={handleLoadMore} disabled={isLoadingMore} startIcon={isLoadingMore ? <CircularProgress size={16} /> : <AddIcon />} sx={{ borderRadius: 2, fontWeight: 600, px: 4 }}>
                {isLoadingMore ? 'Loading...' : 'Load More'}
              </Button>
            </Box>
          )}
        </Box>
      )}

      <Dialog open={deleteDialog.open} onClose={() => setDeleteDialog({ open: false, announcementId: null })} maxWidth="xs" fullWidth>
        <DialogTitle>Delete Notice</DialogTitle>
        <DialogContent>
          <DialogContentText>Are you sure you want to delete this notice? All comments will also be deleted.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialog({ open: false, announcementId: null })}>Cancel</Button>
          <Button color="error" variant="contained" onClick={handleDeleteConfirm} disabled={isDeleting} startIcon={isDeleting ? <CircularProgress size={14} /> : <DeleteIcon />}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default NoticeTab;
