// SPDX-License-Identifier: MIT
import React, { useState } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  CardActions,
  TextField,
  Button,
  CircularProgress,
} from '@mui/material';
import { Campaign as NoticeIcon } from '@mui/icons-material';
import toast from 'react-hot-toast';
import { announcementService } from '../../../services';
import AttachmentPicker from './AttachmentPicker';

const NewNoticeForm = ({ courseId, onCreated }) => {
  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [files, setFiles] = useState([]);
  const [links, setLinks] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const reset = () => { setExpanded(false); setTitle(''); setContent(''); setFiles([]); setLinks([]); };

  const handleSubmit = async () => {
    if (!title.trim() || !content.trim()) { toast.error('Title and content are required'); return; }
    setIsSubmitting(true);
    try {
      const created = await announcementService.createAnnouncement({ courseId, title: title.trim(), content: content.trim(), files, links });
      onCreated(created);
      reset();
      toast.success('Notice posted!');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to post notice');
    } finally { setIsSubmitting(false); }
  };

  return (
    <Card elevation={0} sx={{ border: '1px solid', borderColor: expanded ? 'primary.main' : 'divider', borderRadius: 3, mb: 3, transition: 'border-color 0.2s' }}>
      <CardContent sx={{ pb: expanded ? 1 : '16px !important' }}>
        {!expanded ? (
          <Box onClick={() => setExpanded(true)} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, cursor: 'pointer', color: 'text.disabled', '&:hover': { color: 'primary.main' } }}>
            <NoticeIcon />
            <Typography variant="body1">Share a notice with your class...</Typography>
          </Box>
        ) : (
          <>
            <TextField autoFocus fullWidth label="Notice Title" value={title} onChange={(e) => setTitle(e.target.value)} size="small" sx={{ mb: 2, '& .MuiOutlinedInput-root': { borderRadius: 2 } }} />
            <TextField fullWidth multiline minRows={3} label="Content" placeholder="What do you want to announce?" value={content} onChange={(e) => setContent(e.target.value)} sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }} />
            <AttachmentPicker files={files} setFiles={setFiles} links={links} setLinks={setLinks} />
          </>
        )}
      </CardContent>
      {expanded && (
        <CardActions sx={{ px: 2, pb: 2, justifyContent: 'flex-end', gap: 1 }}>
          <Button size="small" onClick={reset}>Cancel</Button>
          <Button size="small" variant="contained" onClick={handleSubmit} disabled={isSubmitting || !title.trim() || !content.trim()} startIcon={isSubmitting ? <CircularProgress size={14} /> : <NoticeIcon />} sx={{ borderRadius: 2, fontWeight: 600 }}>Post</Button>
        </CardActions>
      )}
    </Card>
  );
};

export default NewNoticeForm;
