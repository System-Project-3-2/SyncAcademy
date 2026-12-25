// SPDX-License-Identifier: MIT
import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  CardActions,
  Avatar,
  TextField,
  Button,
  IconButton,
  Chip,
  Tooltip,
  Paper,
  alpha,
  useTheme,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from '@mui/material';
import {
  Send as SendIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  ArrowBack as BackIcon,
  CheckCircle as SolvedIcon,
  RadioButtonUnchecked as OpenIcon,
  Reply as ReplyIcon,
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import { discussionService } from '../../../services';
import { getInitials, timeAgo } from './helpers';
import ContributionBadge from './ContributionBadge';
import LinkifiedText from './LinkifiedText';
import VoteControls from './VoteControls';
import AttachmentList from './AttachmentList';
import AttachmentPicker from './AttachmentPicker';
import ReplyItem from './ReplyItem';

const DiscussionDetail = ({
  discussion: initialDiscussion, currentUserId, currentUserRole,
  courseTeacherId, onBack, onDiscussionUpdated, onDiscussionDeleted,
}) => {
  const theme = useTheme();
  const [discussion, setDiscussion] = useState(initialDiscussion);
  const [replyContent, setReplyContent] = useState('');
  const [replyFiles, setReplyFiles] = useState([]);
  const [replyLinks, setReplyLinks] = useState([]);
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [isEditingDiscussion, setIsEditingDiscussion] = useState(false);
  const [editTitle, setEditTitle] = useState(initialDiscussion.title);
  const [editContent, setEditContent] = useState(initialDiscussion.content);
  const [editFiles, setEditFiles] = useState([]);
  const [editLinks, setEditLinks] = useState(initialDiscussion.links || []);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const isAuthor = discussion.author?._id === currentUserId;
  const isAdmin = currentUserRole === 'admin';
  const isTeacher = currentUserRole === 'teacher';
  const canManage = isAuthor || isAdmin || (isTeacher && courseTeacherId === currentUserId);
  const canAccept = isAuthor || isAdmin || (isTeacher && courseTeacherId === currentUserId);
  const canToggleStatus = canAccept;

  useEffect(() => { setDiscussion(initialDiscussion); }, [initialDiscussion]);

  const updateLocal = (updated) => {
    setDiscussion(updated);
    onDiscussionUpdated(updated);
  };

  const handleSendReply = async () => {
    if (!replyContent.trim()) return;
    setIsSendingReply(true);
    try {
      const updated = await discussionService.addReply(discussion._id, { content: replyContent, files: replyFiles, links: replyLinks });
      updateLocal(updated);
      setReplyContent('');
      setReplyFiles([]);
      setReplyLinks([]);
      toast.success('Reply posted');
    } catch { toast.error('Failed to post reply'); }
    finally { setIsSendingReply(false); }
  };

  const handleSaveEdit = async () => {
    if (!editTitle.trim() || !editContent.trim()) { toast.error('Title and content required'); return; }
    setIsSavingEdit(true);
    try {
      const updated = await discussionService.updateDiscussion(discussion._id, { title: editTitle, content: editContent, links: editLinks, files: editFiles });
      updateLocal(updated);
      setIsEditingDiscussion(false);
      setEditFiles([]);
      toast.success('Discussion updated');
    } catch { toast.error('Failed to update'); }
    finally { setIsSavingEdit(false); }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await discussionService.deleteDiscussion(discussion._id);
      onDiscussionDeleted(discussion._id);
      toast.success('Discussion deleted');
    } catch { toast.error('Failed to delete'); }
    finally { setIsDeleting(false); setDeleteDialogOpen(false); }
  };

  const handleToggleStatus = async () => {
    try {
      const result = await discussionService.toggleStatus(discussion._id);
      const updatedStatus = { ...discussion, status: result.status };
      setDiscussion(updatedStatus);
      onDiscussionUpdated(updatedStatus);
      toast.success(result.message);
    } catch { toast.error('Failed to update status'); }
  };

  return (
    <Box>
      <Button startIcon={<BackIcon />} onClick={onBack} size="small" sx={{ mb: 2, color: 'text.secondary', textTransform: 'none' }}>
        All Discussions
      </Button>

      <Card
        elevation={0}
        sx={{
          border: '1px solid',
          borderColor: discussion.status === 'solved' ? alpha(theme.palette.success.main, 0.4) : 'divider',
          borderRadius: 3, mb: 2,
        }}
      >
        <CardContent>
          <Box sx={{ display: 'flex', gap: 1.5, mb: 1.5 }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
              <Avatar src={discussion.author?.avatar || ''} sx={{ width: 44, height: 44, bgcolor: alpha(theme.palette.primary.main, 0.85), fontWeight: 700, flexShrink: 0 }}>
                {getInitials(discussion.author?.name)}
              </Avatar>
              <VoteControls
                votes={discussion.votes || []}
                currentUserId={currentUserId}
                onVote={async (val) => {
                  try {
                    const updated = await discussionService.voteDiscussion(discussion._id, val);
                    updateLocal(updated);
                  } catch { toast.error('Failed to vote'); }
                }}
              />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Typography variant="subtitle2" fontWeight={700}>{discussion.author?.name}</Typography>
                <ContributionBadge contribution={discussion.author?.contribution} />
                <Typography variant="caption" color="text.disabled">{timeAgo(discussion.createdAt)}</Typography>
                <Chip label={discussion.status === 'solved' ? 'Solved' : 'Open'} size="small" color={discussion.status === 'solved' ? 'success' : 'warning'} sx={{ height: 18, fontSize: '0.65rem', fontWeight: 700 }} />
                {discussion.tags?.map((t, i) => <Chip key={i} label={t} size="small" variant="outlined" sx={{ height: 16, fontSize: '0.6rem' }} />)}
              </Box>
            </Box>
            {(canManage || canAccept) && (
              <Box sx={{ display: 'flex', gap: 0.5 }}>
                {canToggleStatus && (
                  <Tooltip title={discussion.status === 'solved' ? 'Reopen discussion' : 'Mark as solved'}>
                    <IconButton size="small" onClick={handleToggleStatus} sx={{ color: discussion.status === 'solved' ? 'success.main' : 'text.disabled' }}>
                      {discussion.status === 'solved' ? <SolvedIcon fontSize="small" /> : <OpenIcon fontSize="small" />}
                    </IconButton>
                  </Tooltip>
                )}
                {(isAuthor || isAdmin) && (
                  <Tooltip title="Edit discussion">
                    <IconButton size="small" onClick={() => setIsEditingDiscussion(true)} sx={{ color: 'text.disabled', '&:hover': { color: 'primary.main' } }}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
                {canManage && (
                  <Tooltip title="Delete discussion">
                    <IconButton size="small" onClick={() => setDeleteDialogOpen(true)} sx={{ color: 'text.disabled', '&:hover': { color: 'error.main' } }}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
              </Box>
            )}
          </Box>

          {isEditingDiscussion ? (
            <Box>
              <TextField autoFocus fullWidth label="Title" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} size="small" sx={{ mb: 1.5, '& .MuiOutlinedInput-root': { borderRadius: 2 } }} />
              <TextField fullWidth multiline minRows={3} label="Content" value={editContent} onChange={(e) => setEditContent(e.target.value)} sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }} />
              <AttachmentPicker files={editFiles} setFiles={setEditFiles} links={editLinks} setLinks={setEditLinks} />
              <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', mt: 1.5 }}>
                <Button size="small" onClick={() => { setIsEditingDiscussion(false); setEditFiles([]); setEditLinks(discussion.links || []); }}>Cancel</Button>
                <Button size="small" variant="contained" onClick={handleSaveEdit} disabled={isSavingEdit} startIcon={isSavingEdit ? <CircularProgress size={14} /> : <SendIcon />}>Save</Button>
              </Box>
            </Box>
          ) : (
            <>
              <Typography variant="h6" fontWeight={700} gutterBottom>{discussion.title}</Typography>
              <LinkifiedText text={discussion.content} variant="body1" color="text.secondary" />
              <AttachmentList attachments={discussion.attachments} links={discussion.links} />
            </>
          )}
        </CardContent>
      </Card>

      <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>
        {discussion.replies?.length || 0} Repl{discussion.replies?.length !== 1 ? 'ies' : 'y'}
      </Typography>

      {discussion.replies?.length > 0
        ? discussion.replies.map((reply) => (
          <ReplyItem
            key={reply._id}
            reply={reply}
            currentUserId={currentUserId}
            currentUserRole={currentUserRole}
            canAccept={canAccept}
            discussionId={discussion._id}
            courseTeacherId={courseTeacherId}
            onReplyUpdated={(updated) => updateLocal(updated)}
          />
        ))
        : (
          <Paper elevation={0} sx={{ p: 3, textAlign: 'center', borderRadius: 3, border: '1px solid', borderColor: 'divider', mb: 2 }}>
            <Typography variant="body2" color="text.disabled">No replies yet. Be the first to help!</Typography>
          </Paper>
        )
      }

      <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 3, mt: 2 }}>
        <CardContent>
          <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>Post a Reply</Typography>
          <TextField
            fullWidth multiline minRows={3}
            placeholder="Write your reply or solution here..."
            value={replyContent}
            onChange={(e) => setReplyContent(e.target.value)}
            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
          />
          <AttachmentPicker files={replyFiles} setFiles={setReplyFiles} links={replyLinks} setLinks={setReplyLinks} />
        </CardContent>
        <CardActions sx={{ px: 2, pb: 2, pt: 0, justifyContent: 'flex-end' }}>
          <Button
            variant="contained"
            onClick={handleSendReply}
            disabled={!replyContent.trim() || isSendingReply}
            startIcon={isSendingReply ? <CircularProgress size={14} /> : <ReplyIcon />}
            sx={{ borderRadius: 2, fontWeight: 600 }}
          >
            Reply
          </Button>
        </CardActions>
      </Card>

      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete Discussion</DialogTitle>
        <DialogContent><DialogContentText>This will permanently delete the discussion and all its replies.</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={handleDelete} disabled={isDeleting} startIcon={isDeleting ? <CircularProgress size={14} /> : <DeleteIcon />}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default DiscussionDetail;
