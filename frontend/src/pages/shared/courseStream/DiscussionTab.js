// SPDX-License-Identifier: MIT
import React, { useState, useEffect, useCallback } from 'react';
import { Box, Typography, Button, Chip, Paper, CircularProgress } from '@mui/material';
import { Add as AddIcon, Forum as DiscussionIcon } from '@mui/icons-material';
import toast from 'react-hot-toast';
import { discussionService } from '../../../services';
import { LoadingSpinner } from '../../../components';
import DiscussionListCard from './DiscussionListCard';
import DiscussionDetail from './DiscussionDetail';
import NewDiscussionForm from './NewDiscussionForm';

// =============================================================================
// DISCUSSION TAB
// =============================================================================

const DiscussionTab = ({ courseId, course, currentUserId, currentUserRole }) => {
  const [discussions, setDiscussions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ pages: 1 });
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [selectedDiscussion, setSelectedDiscussion] = useState(null);

  const courseTeacherId = course?.createdBy?._id;

  const fetchDiscussions = useCallback(async (pageNum = 1, append = false, status = statusFilter) => {
    try {
      const data = await discussionService.getDiscussionsByCourse(courseId, { page: pageNum, limit: 10, status });
      setDiscussions((prev) => append ? [...prev, ...data.discussions] : data.discussions);
      setPagination(data.pagination);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to load discussions');
    } finally { setIsLoading(false); setIsLoadingMore(false); }
  }, [courseId, statusFilter]);

  useEffect(() => { fetchDiscussions(1); }, [fetchDiscussions]);

  const handleFilterChange = (status) => {
    setStatusFilter(status);
    setIsLoading(true);
    setPage(1);
    fetchDiscussions(1, false, status);
  };

  const handleLoadMore = async () => {
    const next = page + 1;
    setPage(next);
    setIsLoadingMore(true);
    await fetchDiscussions(next, true);
  };

  const handleDiscussionClick = async (d) => {
    try {
      const full = await discussionService.getDiscussion(d._id);
      setSelectedDiscussion(full);
    } catch { toast.error('Failed to load discussion'); }
  };

  const handleDiscussionUpdated = (updated) => {
    setDiscussions((prev) => prev.map((d) =>
      d._id === updated._id ? { ...d, ...updated, replyCount: updated.replies?.length ?? d.replyCount } : d
    ));
    if (selectedDiscussion?._id === updated._id) setSelectedDiscussion(updated);
  };

  const handleDiscussionDeleted = (id) => {
    setDiscussions((prev) => prev.filter((d) => d._id !== id));
    setSelectedDiscussion(null);
  };

  const handleCreated = (created) => {
    setDiscussions((prev) => [{ ...created, replyCount: 0 }, ...prev]);
    setShowNewForm(false);
    handleDiscussionClick(created);
  };

  if (isLoading) return <LoadingSpinner message="Loading discussions..." />;

  if (selectedDiscussion) {
    return (
      <DiscussionDetail
        discussion={selectedDiscussion}
        currentUserId={currentUserId}
        currentUserRole={currentUserRole}
        courseTeacherId={courseTeacherId}
        onBack={() => setSelectedDiscussion(null)}
        onDiscussionUpdated={handleDiscussionUpdated}
        onDiscussionDeleted={handleDiscussionDeleted}
      />
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 3, flexWrap: 'wrap' }}>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setShowNewForm((p) => !p)}
          sx={{ borderRadius: 2, fontWeight: 600 }}
        >
          {showNewForm ? 'Cancel' : 'New Discussion'}
        </Button>
        <Box sx={{ display: 'flex', gap: 0.75 }}>
          {[['', 'All'], ['open', 'Open'], ['solved', 'Solved']].map(([val, label]) => (
            <Chip
              key={val}
              label={label}
              size="small"
              onClick={() => handleFilterChange(val)}
              color={statusFilter === val ? 'primary' : 'default'}
              variant={statusFilter === val ? 'filled' : 'outlined'}
              sx={{ cursor: 'pointer', fontWeight: statusFilter === val ? 700 : 400 }}
            />
          ))}
        </Box>
      </Box>

      {showNewForm && (
        <NewDiscussionForm
          courseId={courseId}
          onCreated={handleCreated}
          onCancel={() => setShowNewForm(false)}
        />
      )}

      {discussions.length === 0 ? (
        <Paper elevation={0} sx={{ p: 5, textAlign: 'center', borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
          <DiscussionIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 2 }} />
          <Typography variant="h6" color="text.secondary" gutterBottom>No discussions yet</Typography>
          <Typography variant="body2" color="text.disabled">
            Start a discussion to ask questions or share problems with your class.
          </Typography>
        </Paper>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {discussions.map((d) => (
            <DiscussionListCard key={d._id} discussion={d} onClick={() => handleDiscussionClick(d)} />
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
    </Box>
  );
};

export default DiscussionTab;
