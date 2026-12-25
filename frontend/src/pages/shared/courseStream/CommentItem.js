// SPDX-License-Identifier: MIT
import React, { useState } from 'react';
import {
  Box,
  Typography,
  Avatar,
  TextField,
  IconButton,
  Collapse,
  Tooltip,
  alpha,
  useTheme,
  CircularProgress,
} from '@mui/material';
import {
  Send as SendIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import { announcementService } from '../../../services';
import { getInitials, timeAgo } from './helpers';
import ContributionBadge from './ContributionBadge';
import LinkifiedText from './LinkifiedText';

// =============================================================================
// NOTICE TAB COMPONENTS
// =============================================================================

const CommentItem = ({ comment, announcementId, currentUserId, currentUserRole, onEdit, onDelete, onCommentUpdated }) => {
  const theme = useTheme();
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(comment.text);
  const [isSaving, setIsSaving] = useState(false);
  const [showReplies, setShowReplies] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [isReplying, setIsReplying] = useState(false);
  const [isSendingReply, setIsSendingReply] = useState(false);

  const canEdit = comment.user?._id === currentUserId;
  const canDelete = comment.user?._id === currentUserId || currentUserRole === 'admin';

  const handleSave = async () => {
    if (!editText.trim()) return;
    setIsSaving(true);
    try {
      await onEdit(comment._id, editText);
      setIsEditing(false);
    } catch {
      toast.error('Failed to update comment');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendReply = async () => {
    if (!replyText.trim()) return;
    setIsSendingReply(true);
    try {
      const updated = await announcementService.addCommentReply(announcementId, comment._id, replyText);
      onCommentUpdated(updated);
      setReplyText('');
      setIsReplying(false);
      setShowReplies(true);
    } catch { toast.error('Failed to add reply'); }
    finally { setIsSendingReply(false); }
  };

  const handleEditReply = async (replyId, text) => {
    const updated = await announcementService.editCommentReply(announcementId, comment._id, replyId, text);
    onCommentUpdated(updated);
  };

  const handleDeleteReply = async (replyId) => {
    try {
      const updated = await announcementService.deleteCommentReply(announcementId, comment._id, replyId);
      onCommentUpdated(updated);
    } catch { toast.error('Failed to delete reply'); }
  };

  const replyCount = comment.replies?.length || 0;

  return (
    <Box sx={{ py: 1 }}>
      <Box sx={{ display: 'flex', gap: 1.5 }}>
        <Avatar
          src={comment.user?.avatar || ''}
          sx={{
            width: 32, height: 32,
            bgcolor: alpha(theme.palette.secondary.main, 0.8),
            fontSize: '0.75rem', fontWeight: 700, flexShrink: 0,
          }}
        >
          {getInitials(comment.user?.name)}
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {isEditing ? (
            <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
              <TextField
                autoFocus size="small" fullWidth
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSave(); } }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: 3 } }}
              />
              <IconButton size="small" color="primary" onClick={handleSave} disabled={isSaving}>
                {isSaving ? <CircularProgress size={16} /> : <SendIcon fontSize="small" />}
              </IconButton>
              <IconButton size="small" onClick={() => { setIsEditing(false); setEditText(comment.text); }}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </Box>
          ) : (
            <>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
                <Typography variant="caption" fontWeight={700}>{comment.user?.name || 'Unknown'}</Typography>
                <ContributionBadge contribution={comment.user?.contribution} />
                <Typography variant="caption" color="text.disabled" sx={{ ml: 0.5 }}>{timeAgo(comment.createdAt)}</Typography>
                {comment.editedAt && (
                  <Typography variant="caption" color="text.disabled" sx={{ fontStyle: 'italic' }}>(edited)</Typography>
                )}
                <Box sx={{ ml: 'auto', display: 'flex', gap: 0.25 }}>
                  {canEdit && (
                    <Tooltip title="Edit comment">
                      <IconButton size="small" onClick={() => setIsEditing(true)} sx={{ p: 0.25, color: 'text.disabled', '&:hover': { color: 'primary.main' } }}>
                        <EditIcon sx={{ fontSize: 13 }} />
                      </IconButton>
                    </Tooltip>
                  )}
                  {canDelete && (
                    <Tooltip title="Delete comment">
                      <IconButton size="small" onClick={() => onDelete(comment._id)} sx={{ p: 0.25, color: 'text.disabled', '&:hover': { color: 'error.main' } }}>
                        <DeleteIcon sx={{ fontSize: 13 }} />
                      </IconButton>
                    </Tooltip>
                  )}
                </Box>
              </Box>
              <LinkifiedText text={comment.text} variant="body2" />
              {/* Reply / View Replies buttons */}
              <Box sx={{ display: 'flex', gap: 1.5, mt: 0.5 }}>
                <Typography
                  variant="caption"
                  sx={{ cursor: 'pointer', fontWeight: 600, color: 'text.secondary', '&:hover': { color: 'primary.main' } }}
                  onClick={() => setIsReplying((p) => !p)}
                >
                  Reply
                </Typography>
                {replyCount > 0 && (
                  <Typography
                    variant="caption"
                    sx={{ cursor: 'pointer', fontWeight: 600, color: 'text.secondary', '&:hover': { color: 'primary.main' } }}
                    onClick={() => setShowReplies((p) => !p)}
                  >
                    {showReplies ? 'Hide' : 'View'} {replyCount} repl{replyCount !== 1 ? 'ies' : 'y'}
                  </Typography>
                )}
              </Box>
            </>
          )}

          {/* Inline reply input */}
          {isReplying && !isEditing && (
            <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center', mt: 1 }}>
              <TextField
                autoFocus size="small" fullWidth
                placeholder="Write a reply..."
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendReply(); } }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: 3 } }}
              />
              <IconButton size="small" color="primary" onClick={handleSendReply} disabled={!replyText.trim() || isSendingReply}>
                {isSendingReply ? <CircularProgress size={16} /> : <SendIcon fontSize="small" />}
              </IconButton>
              <IconButton size="small" onClick={() => { setIsReplying(false); setReplyText(''); }}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </Box>
          )}

          {/* Nested replies */}
          <Collapse in={showReplies} timeout="auto" unmountOnExit>
            <Box sx={{ mt: 1, pl: 1, borderLeft: '2px solid', borderColor: 'divider' }}>
              {comment.replies?.map((reply) => (
                <CommentReplyItem
                  key={reply._id}
                  reply={reply}
                  currentUserId={currentUserId}
                  currentUserRole={currentUserRole}
                  onEdit={handleEditReply}
                  onDelete={handleDeleteReply}
                  onReply={(name) => { setReplyText(`@${name} `); setIsReplying(true); setShowReplies(true); }}
                />
              ))}
            </Box>
          </Collapse>
        </Box>
      </Box>
    </Box>
  );
};

/** Nested reply under a comment (Facebook-style) */
const CommentReplyItem = ({ reply, currentUserId, currentUserRole, onEdit, onDelete, onReply }) => {
  const theme = useTheme();
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(reply.text);
  const [isSaving, setIsSaving] = useState(false);

  const canEdit = reply.user?._id === currentUserId;
  const canDelete = reply.user?._id === currentUserId || currentUserRole === 'admin';

  const handleSave = async () => {
    if (!editText.trim()) return;
    setIsSaving(true);
    try {
      await onEdit(reply._id, editText);
      setIsEditing(false);
    } catch { toast.error('Failed to update reply'); }
    finally { setIsSaving(false); }
  };

  return (
    <Box sx={{ display: 'flex', gap: 1, py: 0.75 }}>
      <Avatar
        src={reply.user?.avatar || ''}
        sx={{
          width: 24, height: 24,
          bgcolor: alpha(theme.palette.info.main, 0.7),
          fontSize: '0.65rem', fontWeight: 700, flexShrink: 0,
        }}
      >
        {getInitials(reply.user?.name)}
      </Avatar>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        {isEditing ? (
          <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
            <TextField
              autoFocus size="small" fullWidth value={editText}
              onChange={(e) => setEditText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSave(); } }}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: 3 } }}
            />
            <IconButton size="small" color="primary" onClick={handleSave} disabled={isSaving}>
              {isSaving ? <CircularProgress size={14} /> : <SendIcon sx={{ fontSize: 14 }} />}
            </IconButton>
            <IconButton size="small" onClick={() => { setIsEditing(false); setEditText(reply.text); }}>
              <CloseIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Box>
        ) : (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
              <Typography variant="caption" fontWeight={700} sx={{ fontSize: '0.7rem' }}>{reply.user?.name || 'Unknown'}</Typography>
              <ContributionBadge contribution={reply.user?.contribution} />
              <Typography variant="caption" color="text.disabled" sx={{ fontSize: '0.65rem' }}>{timeAgo(reply.createdAt)}</Typography>
              {reply.editedAt && <Typography variant="caption" color="text.disabled" sx={{ fontStyle: 'italic', fontSize: '0.65rem' }}>(edited)</Typography>}
              <Box sx={{ ml: 'auto', display: 'flex', gap: 0.25 }}>
                {canEdit && (
                  <Tooltip title="Edit">
                    <IconButton size="small" onClick={() => setIsEditing(true)} sx={{ p: 0.15, color: 'text.disabled', '&:hover': { color: 'primary.main' } }}>
                      <EditIcon sx={{ fontSize: 11 }} />
                    </IconButton>
                  </Tooltip>
                )}
                {canDelete && (
                  <Tooltip title="Delete">
                    <IconButton size="small" onClick={() => onDelete(reply._id)} sx={{ p: 0.15, color: 'text.disabled', '&:hover': { color: 'error.main' } }}>
                      <DeleteIcon sx={{ fontSize: 11 }} />
                    </IconButton>
                  </Tooltip>
                )}
              </Box>
            </Box>
            <LinkifiedText text={reply.text} variant="body2" sx={{ fontSize: '0.8rem' }} />
            <Typography
              variant="caption"
              sx={{ cursor: 'pointer', fontWeight: 600, color: 'text.secondary', '&:hover': { color: 'primary.main' }, mt: 0.25, display: 'inline-block' }}
              onClick={() => onReply && onReply(reply.user?.name || '')}
            >
              Reply
            </Typography>
          </>
        )}
      </Box>
    </Box>
  );
};

export default CommentItem;
