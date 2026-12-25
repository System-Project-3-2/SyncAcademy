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
  Chip,
  CircularProgress,
} from '@mui/material';
import { Forum as DiscussionIcon } from '@mui/icons-material';
import toast from 'react-hot-toast';
import { discussionService } from '../../../services';
import AttachmentPicker from './AttachmentPicker';

const NewDiscussionForm = ({ courseId, onCreated, onCancel }) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [files, setFiles] = useState([]);
  const [links, setLinks] = useState([]);
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAddTag = () => {
    const t = tagInput.trim();
    if (!t || tags.includes(t)) return;
    setTags((prev) => [...prev, t]);
    setTagInput('');
  };

  const handleSubmit = async () => {
    if (!title.trim() || !content.trim()) { toast.error('Title and content are required'); return; }
    setIsSubmitting(true);
    try {
      const created = await discussionService.createDiscussion({ courseId, title: title.trim(), content: content.trim(), files, links, tags });
      onCreated(created);
      toast.success('Discussion posted!');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to post discussion');
    } finally { setIsSubmitting(false); }
  };

  return (
    <Card elevation={0} sx={{ border: '1px solid', borderColor: 'primary.main', borderRadius: 3, mb: 3 }}>
      <CardContent>
        <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 2 }}>New Discussion</Typography>
        <TextField autoFocus fullWidth label="Title / Problem Summary" value={title} onChange={(e) => setTitle(e.target.value)} size="small" sx={{ mb: 2, '& .MuiOutlinedInput-root': { borderRadius: 2 } }} />
        <TextField fullWidth multiline minRows={4} label="Describe the problem in detail" value={content} onChange={(e) => setContent(e.target.value)} sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }} />
        <AttachmentPicker files={files} setFiles={setFiles} links={links} setLinks={setLinks} />
        <Box sx={{ mt: 1.5, display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <TextField
            size="small"
            placeholder="Add a tag (e.g. homework)"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddTag(); } }}
            sx={{ flex: 1, minWidth: 160, '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
          />
          <Button size="small" onClick={handleAddTag} variant="outlined" sx={{ borderRadius: 2 }}>Add Tag</Button>
          {tags.map((t, i) => (
            <Chip key={i} label={t} size="small" onDelete={() => setTags((prev) => prev.filter((_, idx) => idx !== i))} />
          ))}
        </Box>
      </CardContent>
      <CardActions sx={{ px: 2, pb: 2, pt: 0, justifyContent: 'flex-end', gap: 1 }}>
        <Button size="small" onClick={onCancel}>Cancel</Button>
        <Button size="small" variant="contained" onClick={handleSubmit} disabled={isSubmitting || !title.trim() || !content.trim()} startIcon={isSubmitting ? <CircularProgress size={14} /> : <DiscussionIcon />} sx={{ borderRadius: 2, fontWeight: 600 }}>Post Discussion</Button>
      </CardActions>
    </Card>
  );
};

export default NewDiscussionForm;
