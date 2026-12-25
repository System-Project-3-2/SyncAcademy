// SPDX-License-Identifier: MIT
import React, { useState } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Avatar,
  TextField,
  IconButton,
  Chip,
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
  TaskAlt as AcceptIcon,
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import { discussionService } from '../../../services';
import { getInitials, timeAgo } from './helpers';
import ContributionBadge from './ContributionBadge';
import LinkifiedText from './LinkifiedText';
import VoteControls from './VoteControls';
import AttachmentList from './AttachmentList';

// =============================================================================
// DISCUSSION TAB COMPONENTS
// =============================================================================

// Nested sub-reply inside a discussion reply (Facebook-style)
const DiscussionSubReplyItem = ({ subReply, currentUserId, currentUserRole, onEdit, onDelete, onReply }) => {
  const theme = useTheme();
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(subReply.content);
  const [isSaving, setIsSaving] = useState(false);

  const canEdit = subReply.user?._id === currentUserId;
  const canDelete = subReply.user?._id === currentUserId || currentUserRole === 'admin';

  const handleSave = async () => {
    if (!editText.trim()) return;
    setIsSaving(true);
    try {
      await onEdit(subReply._id, editText);
      setIsEditing(false);
    } catch { toast.error('Failed to update reply'); }
    finally { setIsSaving(false); }
  };

  return (
    <Box sx={{ display: 'flex', gap: 1, py: 0.75 }}>
      <Avatar
        src={subReply.user?.avatar || ''}
        sx={{ width: 24, height: 24, bgcolor: alpha(theme.palette.info.main, 0.7), fontSize: '0.65rem', fontWeight: 700, flexShrink: 0 }}
      >
        {getInitials(subReply.user?.name)}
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
            <IconButton size="small" onClick={() => { setIsEditing(false); setEditText(subReply.content); }}>
              <CloseIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Box>
        ) : (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
              <Typography variant="caption" fontWeight={700} sx={{ fontSize: '0.7rem' }}>{subReply.user?.name || 'Unknown'}</Typography>
              <ContributionBadge contribution={subReply.user?.contribution} />
              <Typography variant="caption" color="text.disabled" sx={{ fontSize: '0.65rem' }}>{timeAgo(subReply.createdAt)}</Typography>
              {subReply.editedAt && <Typography variant="caption" color="text.disabled" sx={{ fontStyle: 'italic', fontSize: '0.65rem' }}>(edited)</Typography>}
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
                    <IconButton size="small" onClick={() => onDelete(subReply._id)} sx={{ p: 0.15, color: 'text.disabled', '&:hover': { color: 'error.main' } }}>
                      <DeleteIcon sx={{ fontSize: 11 }} />
                    </IconButton>
                  </Tooltip>
                )}
              </Box>
            </Box>
            <LinkifiedText text={subReply.content} variant="body2" sx={{ fontSize: '0.8rem' }} />
            <Typography
              variant="caption"
              sx={{ cursor: 'pointer', fontWeight: 600, color: 'text.secondary', '&:hover': { color: 'primary.main' }, mt: 0.25, display: 'inline-block' }}
              onClick={() => onReply && onReply(subReply.user?.name || '')}
            >
              Reply
            </Typography>
          </>
        )}
      </Box>
    </Box>
  );
};

const ReplyItem = ({
  reply, currentUserId, currentUserRole,
  canAccept, discussionId, courseTeacherId, onReplyUpdated,
}) => {
  const theme = useTheme();
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(reply.content);
  const [isSaving, setIsSaving] = useState(false);
  const [showReplyForm, setShowReplyForm] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [showSubReplies, setShowSubReplies] = useState(false);

  const isOwner = reply.user?._id === currentUserId;
  const isAdmin = currentUserRole === 'admin';
  const isTeacher = currentUserRole === 'teacher';
  const canEdit = isOwner;
  const canDelete = isOwner || isAdmin || (isTeacher && courseTeacherId === currentUserId);
  const subReplies = reply.subReplies || [];

  const handleSaveEdit = async () => {
    if (!editText.trim()) return;
    setIsSaving(true);
    try {
      const updated = await discussionService.editReply(discussionId, reply._id, editText);
      onReplyUpdated(updated);
      setIsEditing(false);
      toast.success('Reply updated');
    } catch { toast.error('Failed to update reply'); }
    finally { setIsSaving(false); }
  };

  const handleDelete = async () => {
    try {
      const updated = await discussionService.deleteReply(discussionId, reply._id);
      onReplyUpdated(updated);
    } catch { toast.error('Failed to delete reply'); }
  };

  const handleAccept = async () => {
    try {
      const updated = await discussionService.acceptReply(discussionId, reply._id);
      onReplyUpdated(updated);
      toast.success(reply.isAccepted ? 'Acceptance removed' : 'Marked as accepted answer!');
    } catch { toast.error('Failed to update'); }
  };

  const handleSendSubReply = async () => {
    if (!replyText.trim()) return;
    setIsSendingReply(true);
    try {
      const updated = await discussionService.addSubReply(discussionId, reply._id, replyText);
      setReplyText('');
      setShowReplyForm(false);
      setShowSubReplies(true);
      onReplyUpdated(updated);
    } catch { toast.error('Failed to add reply'); }
    finally { setIsSendingReply(false); }
  };

  const handleEditSubReply = async (subReplyId, content) => {
    const updated = await discussionService.editSubReply(discussionId, reply._id, subReplyId, content);
    onReplyUpdated(updated);
  };

  const handleDeleteSubReply = async (subReplyId) => {
    try {
      const updated = await discussionService.deleteSubReply(discussionId, reply._id, subReplyId);
      onReplyUpdated(updated);
    } catch { toast.error('Failed to delete reply'); }
  };

  return (
    <Card
      elevation={0}
      sx={{
        ml: 2, mb: 1.5,
        border: '1px solid',
        borderColor: reply.isAccepted ? alpha(theme.palette.success.main, 0.5) : 'divider',
        borderRadius: 2.5,
        bgcolor: reply.isAccepted ? alpha(theme.palette.success.main, 0.03) : 'background.paper',
      }}
    >
      <CardContent sx={{ py: 1.5, px: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
            <Avatar src={reply.user?.avatar || ''} sx={{ width: 32, height: 32, bgcolor: alpha(theme.palette.secondary.main, 0.75), fontSize: '0.75rem', fontWeight: 700, flexShrink: 0 }}>
              {getInitials(reply.user?.name)}
            </Avatar>
            <VoteControls
              votes={reply.votes || []}
              currentUserId={currentUserId}
              onVote={async (val) => {
                try {
                  const updated = await discussionService.voteReply(discussionId, reply._id, val);
                  onReplyUpdated(updated);
                } catch { toast.error('Failed to vote'); }
              }}
            />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.5 }}>
              <Typography variant="caption" fontWeight={700}>{reply.user?.name || 'Unknown'}</Typography>
              <ContributionBadge contribution={reply.user?.contribution} />
              {reply.user?.role === 'teacher' && <Chip label="Teacher" size="small" color="primary" variant="outlined" sx={{ height: 16, fontSize: '0.6rem' }} />}
              <Typography variant="caption" color="text.disabled">{timeAgo(reply.createdAt)}</Typography>
              {reply.editedAt && <Typography variant="caption" color="text.disabled" sx={{ fontStyle: 'italic' }}>(edited)</Typography>}
              {reply.isAccepted && (
                <Chip icon={<AcceptIcon sx={{ fontSize: '12px !important' }} />} label="Accepted" size="small" color="success" sx={{ height: 20, fontSize: '0.65rem', fontWeight: 700 }} />
              )}
              <Box sx={{ ml: 'auto', display: 'flex', gap: 0.25 }}>
                {canAccept && (
                  <Tooltip title={reply.isAccepted ? 'Remove acceptance' : 'Mark as accepted answer'}>
                    <IconButton size="small" onClick={handleAccept} sx={{ p: 0.25, color: reply.isAccepted ? 'success.main' : 'text.disabled', '&:hover': { color: 'success.main' } }}>
                      <AcceptIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                  </Tooltip>
                )}
                {canEdit && (
                  <Tooltip title="Edit reply">
                    <IconButton size="small" onClick={() => setIsEditing(true)} sx={{ p: 0.25, color: 'text.disabled', '&:hover': { color: 'primary.main' } }}>
                      <EditIcon sx={{ fontSize: 13 }} />
                    </IconButton>
                  </Tooltip>
                )}
                {canDelete && (
                  <Tooltip title="Delete reply">
                    <IconButton size="small" onClick={handleDelete} sx={{ p: 0.25, color: 'text.disabled', '&:hover': { color: 'error.main' } }}>
                      <DeleteIcon sx={{ fontSize: 13 }} />
                    </IconButton>
                  </Tooltip>
                )}
              </Box>
            </Box>

            {isEditing ? (
              <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'flex-start', mt: 0.5 }}>
                <TextField autoFocus fullWidth size="small" multiline minRows={2} value={editText} onChange={(e) => setEditText(e.target.value)} sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }} />
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                  <IconButton size="small" color="primary" onClick={handleSaveEdit} disabled={isSaving}>
                    {isSaving ? <CircularProgress size={14} /> : <SendIcon fontSize="small" />}
                  </IconButton>
                  <IconButton size="small" onClick={() => { setIsEditing(false); setEditText(reply.content); }}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Box>
              </Box>
            ) : (
              <>
                <LinkifiedText text={reply.content} variant="body2" />
                <AttachmentList attachments={reply.attachments} links={reply.links} />
                {/* Action links: Reply + view sub-replies toggle */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 0.75 }}>
                  <Typography
                    variant="caption"
                    sx={{ color: 'primary.main', cursor: 'pointer', fontWeight: 600, '&:hover': { textDecoration: 'underline' } }}
                    onClick={() => { setShowReplyForm((p) => !p); setShowSubReplies(true); }}
                  >
                    Reply
                  </Typography>
                  {subReplies.length > 0 && (
                    <Typography
                      variant="caption"
                      sx={{ color: 'text.secondary', cursor: 'pointer', '&:hover': { color: 'primary.main', textDecoration: 'underline' } }}
                      onClick={() => setShowSubReplies((p) => !p)}
                    >
                      {showSubReplies ? 'Hide' : `View ${subReplies.length}`} {subReplies.length === 1 ? 'reply' : 'replies'}
                    </Typography>
                  )}
                </Box>
              </>
            )}

            {/* Inline reply form */}
            {showReplyForm && !isEditing && (
              <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', mt: 1, pl: 1, borderLeft: '2px solid', borderColor: 'primary.light' }}>
                <TextField
                  autoFocus fullWidth size="small"
                  placeholder={`Reply to ${reply.user?.name || 'this reply'}...`}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendSubReply(); } }}
                  sx={{ '& .MuiOutlinedInput-root': { borderRadius: 3 } }}
                />
                <IconButton size="small" color="primary" onClick={handleSendSubReply} disabled={!replyText.trim() || isSendingReply}>
                  {isSendingReply ? <CircularProgress size={16} /> : <SendIcon sx={{ fontSize: 16 }} />}
                </IconButton>
                <IconButton size="small" onClick={() => { setShowReplyForm(false); setReplyText(''); }}>
                  <CloseIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Box>
            )}

            {/* Nested sub-replies */}
            {showSubReplies && subReplies.length > 0 && (
              <Box sx={{ mt: 1, pl: 1, borderLeft: '2px solid', borderColor: 'divider' }}>
                {subReplies.map((sr) => (
                  <DiscussionSubReplyItem
                    key={sr._id}
                    subReply={sr}
                    currentUserId={currentUserId}
                    currentUserRole={currentUserRole}
                    onEdit={handleEditSubReply}
                    onDelete={handleDeleteSubReply}
                    onReply={(name) => { setReplyText(`@${name} `); setShowReplyForm(true); setShowSubReplies(true); }}
                  />
                ))}
              </Box>
            )}
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
};

export default ReplyItem;
