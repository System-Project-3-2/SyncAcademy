// SPDX-License-Identifier: MIT
import React, { useState } from 'react';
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
  Collapse,
  Divider,
  alpha,
  useTheme,
  CircularProgress,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
} from '@mui/material';
import {
  PushPin as PinIcon,
  PushPinOutlined as UnpinIcon,
  Comment as CommentIcon,
  Send as SendIcon,
  MoreVert as MoreVertIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import { announcementService } from '../../../services';
import { getInitials, timeAgo } from './helpers';
import ContributionBadge from './ContributionBadge';
import LinkifiedText from './LinkifiedText';
import AttachmentList from './AttachmentList';
import AttachmentPicker from './AttachmentPicker';
import CommentItem from './CommentItem';

const AnnouncementCard = ({
  announcement, currentUserId, currentUserRole, courseTeacherId,
  onUpdate, onDelete, onPin, onCommentUpdated,
}) => {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [isSendingComment, setIsSendingComment] = useState(false);
  const [anchorEl, setAnchorEl] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(announcement.title);
  const [editContent, setEditContent] = useState(announcement.content);
  const [editFiles, setEditFiles] = useState([]);
  const [editLinks, setEditLinks] = useState(announcement.links || []);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isPinning, setIsPinning] = useState(false);

  const isAuthor = announcement.author?._id === currentUserId;
  const isAdmin = currentUserRole === 'admin';
  const isTeacher = currentUserRole === 'teacher';
  const canManage = isAuthor || isAdmin;
  const canPin = isAdmin || (isTeacher && courseTeacherId === currentUserId);

  const handleSendComment = async () => {
    if (!commentText.trim()) return;
    setIsSendingComment(true);
    try {
      const updated = await announcementService.addComment(announcement._id, commentText);
      setCommentText('');
      onCommentUpdated(updated);
    } catch { toast.error('Failed to add comment'); }
    finally { setIsSendingComment(false); }
  };

  const handleEditComment = async (commentId, text) => {
    const updated = await announcementService.editComment(announcement._id, commentId, text);
    onCommentUpdated(updated);
  };

  const handleDeleteComment = async (commentId) => {
    try {
      const updated = await announcementService.deleteComment(announcement._id, commentId);
      onCommentUpdated(updated);
    } catch { toast.error('Failed to delete comment'); }
  };

  const handleSaveEdit = async () => {
    if (!editTitle.trim() || !editContent.trim()) { toast.error('Title and content are required'); return; }
    setIsSavingEdit(true);
    try {
      const updated = await announcementService.updateAnnouncement(announcement._id, {
        title: editTitle, content: editContent, links: editLinks, files: editFiles,
      });
      onUpdate(updated);
      setIsEditing(false);
      setEditFiles([]);
      toast.success('Notice updated');
    } catch { toast.error('Failed to update notice'); }
    finally { setIsSavingEdit(false); }
  };

  const handlePin = async () => {
    setIsPinning(true);
    try {
      const result = await announcementService.pinAnnouncement(announcement._id);
      onPin(announcement._id, result.isPinned);
      toast.success(result.message);
    } catch { toast.error('Failed to pin notice'); }
    finally { setIsPinning(false); setAnchorEl(null); }
  };

  return (
    <Card
      elevation={0}
      sx={{
        border: '1px solid',
        borderColor: announcement.isPinned ? alpha(theme.palette.warning.main, 0.5) : 'divider',
        borderRadius: 3,
        transition: 'box-shadow 0.2s',
        '&:hover': { boxShadow: `0 4px 16px ${alpha(theme.palette.primary.main, 0.1)}` },
        bgcolor: announcement.isPinned ? alpha(theme.palette.warning.main, 0.03) : 'background.paper',
      }}
    >
      <CardContent sx={{ pb: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5, mb: 1.5 }}>
          <Avatar src={announcement.author?.avatar || ''} sx={{ width: 40, height: 40, bgcolor: alpha(theme.palette.primary.main, 0.85), fontWeight: 700, fontSize: '0.875rem', flexShrink: 0 }}>
            {getInitials(announcement.author?.name)}
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="subtitle2" fontWeight={700} noWrap>{announcement.author?.name || 'Unknown'}</Typography>
              <ContributionBadge contribution={announcement.author?.contribution} />
              <Typography variant="caption" color="text.disabled">{timeAgo(announcement.createdAt)}</Typography>
              {announcement.isPinned && (
                <Chip icon={<PinIcon sx={{ fontSize: '12px !important' }} />} label="Pinned" size="small" color="warning" sx={{ height: 20, fontSize: '0.65rem', fontWeight: 700 }} />
              )}
            </Box>
            <Typography variant="caption" color="text.secondary">
              {announcement.author?.role === 'teacher' ? 'Teacher' : announcement.author?.role}
            </Typography>
          </Box>
          {(canManage || canPin) && (
            <IconButton size="small" onClick={(e) => setAnchorEl(e.currentTarget)} sx={{ flexShrink: 0 }}>
              <MoreVertIcon fontSize="small" />
            </IconButton>
          )}
          <Menu
            anchorEl={anchorEl}
            open={Boolean(anchorEl)}
            onClose={() => setAnchorEl(null)}
            transformOrigin={{ horizontal: 'right', vertical: 'top' }}
            anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
          >
            {canPin && (
              <MenuItem onClick={handlePin} disabled={isPinning}>
                <ListItemIcon>{announcement.isPinned ? <UnpinIcon fontSize="small" /> : <PinIcon fontSize="small" />}</ListItemIcon>
                <ListItemText>{announcement.isPinned ? 'Unpin' : 'Pin'}</ListItemText>
              </MenuItem>
            )}
            {canManage && (
              <MenuItem onClick={() => { setIsEditing(true); setAnchorEl(null); }}>
                <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
                <ListItemText>Edit</ListItemText>
              </MenuItem>
            )}
            {canManage && (
              <MenuItem onClick={() => { onDelete(announcement._id); setAnchorEl(null); }} sx={{ color: 'error.main' }}>
                <ListItemIcon><DeleteIcon fontSize="small" color="error" /></ListItemIcon>
                <ListItemText>Delete</ListItemText>
              </MenuItem>
            )}
          </Menu>
        </Box>

        {isEditing ? (
          <Box sx={{ mt: 1 }}>
            <TextField fullWidth label="Title" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} size="small" sx={{ mb: 1.5, '& .MuiOutlinedInput-root': { borderRadius: 2 } }} />
            <TextField fullWidth multiline minRows={3} label="Content" value={editContent} onChange={(e) => setEditContent(e.target.value)} size="small" sx={{ mb: 1.5, '& .MuiOutlinedInput-root': { borderRadius: 2 } }} />
            <AttachmentPicker files={editFiles} setFiles={setEditFiles} links={editLinks} setLinks={setEditLinks} />
            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', mt: 1.5 }}>
              <Button size="small" onClick={() => { setIsEditing(false); setEditFiles([]); setEditLinks(announcement.links || []); }} startIcon={<CloseIcon />}>Cancel</Button>
              <Button size="small" variant="contained" onClick={handleSaveEdit} disabled={isSavingEdit} startIcon={isSavingEdit ? <CircularProgress size={14} /> : <SendIcon />}>Save</Button>
            </Box>
          </Box>
        ) : (
          <>
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>{announcement.title}</Typography>
            <LinkifiedText text={announcement.content} variant="body2" color="text.secondary" />
            <AttachmentList attachments={announcement.attachments} links={announcement.links} />
          </>
        )}
      </CardContent>

      {!isEditing && (
        <CardActions sx={{ px: 2, py: 0.5, justifyContent: 'space-between', borderTop: '1px solid', borderColor: 'divider' }}>
          <Button size="small" startIcon={<CommentIcon />} onClick={() => setExpanded((p) => !p)} sx={{ color: 'text.secondary', fontWeight: 500, textTransform: 'none' }}>
            {announcement.comments?.length || 0} comment{announcement.comments?.length !== 1 ? 's' : ''}
          </Button>
          <IconButton size="small" onClick={() => setExpanded((p) => !p)}>
            {expanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
          </IconButton>
        </CardActions>
      )}

      {!isEditing && (
        <Collapse in={expanded} timeout="auto" unmountOnExit>
          <Box sx={{ px: 2, pb: 2 }}>
            <Divider sx={{ mb: 1.5 }} />
            {announcement.comments?.length > 0
              ? announcement.comments.map((c) => (
                <CommentItem
                  key={c._id}
                  comment={c}
                  announcementId={announcement._id}
                  currentUserId={currentUserId}
                  currentUserRole={currentUserRole}
                  onEdit={handleEditComment}
                  onDelete={handleDeleteComment}
                  onCommentUpdated={onCommentUpdated}
                />
              ))
              : <Typography variant="body2" color="text.disabled" sx={{ py: 1 }}>No comments yet. Be the first!</Typography>
            }
            <Divider sx={{ my: 1.5 }} />
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <TextField
                fullWidth size="small"
                placeholder="Write a comment..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendComment(); } }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: 4 } }}
              />
              <IconButton color="primary" onClick={handleSendComment} disabled={!commentText.trim() || isSendingComment}>
                {isSendingComment ? <CircularProgress size={20} /> : <SendIcon />}
              </IconButton>
            </Box>
          </Box>
        </Collapse>
      )}
    </Card>
  );
};

export default AnnouncementCard;
