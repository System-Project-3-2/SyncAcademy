// SPDX-License-Identifier: MIT
import React from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Chip,
  IconButton,
  Tooltip,
  alpha,
  Avatar,
  useTheme,
} from '@mui/material';
import {
  Download as DownloadIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Description as DocumentIcon,
  PictureAsPdf as PdfIcon,
  Article as DocIcon,
  Slideshow as PptIcon,
  CalendarToday as DateIcon,
  Person as PersonIcon,
  Visibility as ViewIcon,
  LocalOffer as TagsIcon,
} from '@mui/icons-material';

// Get file type icon based on file extension
const getFileIcon = (fileUrl, type) => {
  const url = fileUrl?.toLowerCase() || '';
  const materialType = type?.toLowerCase() || '';
  
  if (url.includes('.pdf') || materialType.includes('pdf')) {
    return <PdfIcon sx={{ fontSize: 32, color: '#e53935' }} />;
  } else if (url.includes('.pptx') || url.includes('.ppt') || materialType.includes('ppt') || materialType.includes('presentation') || materialType.includes('slide')) {
    return <PptIcon sx={{ fontSize: 32, color: '#ff6d00' }} />;
  } else if (url.includes('.docx') || url.includes('.doc') || materialType.includes('doc')) {
    return <DocIcon sx={{ fontSize: 32, color: '#1976d2' }} />;
  }
  return <DocumentIcon sx={{ fontSize: 32, color: '#757575' }} />;
};

// Format date nicely
const formatDate = (dateString) => {
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

// Material Card Component
const MaterialCardItem = ({ material, userRole, currentUserId, onDelete, onEdit, onDownload, onView, onViewTags }) => {
  const theme = useTheme();
  const isOwner = material.uploadedBy?._id === currentUserId;
  const canEdit = userRole === 'admin' || (userRole === 'teacher' && isOwner);
  const canDelete = userRole === 'admin' || (userRole === 'teacher' && isOwner);
  const isReadOnly = userRole === 'student';
  const needsReview = canEdit && material.topicTags?.some((tag) => tag.source === 'auto');
  const topicTagCount = Array.isArray(material.topicTags) ? material.topicTags.length : 0;

  return (
    <Card
      elevation={0}
      sx={{
        height: '100%',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 3,
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        bgcolor: 'background.paper',
        '&:hover': {
          borderColor: 'primary.main',
          transform: 'translateY(-4px)',
          boxShadow: `0 12px 24px ${alpha(theme.palette.primary.main, 0.15)}`,
        },
      }}
    >
      {/* Type Badge */}
      <Box
        sx={{
          position: 'absolute',
          top: 12,
          right: 12,
          zIndex: 1,
        }}
      >
        <Chip
          size="small"
          label={material.type}
          sx={{
            bgcolor: alpha(theme.palette.primary.main, 0.1),
            color: 'primary.main',
            fontWeight: 600,
            fontSize: '0.7rem',
          }}
        />
      </Box>

      {/* Card Header with Icon */}
      <Box
        sx={{
          p: 2.5,
          pb: 1.5,
          display: 'flex',
          alignItems: 'flex-start',
          gap: 2,
        }}
      >
        <Box
          sx={{
            p: 1.5,
            borderRadius: 2,
            bgcolor: alpha(theme.palette.primary.main, 0.08),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {getFileIcon(material.fileUrl, material.type)}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0, pr: { xs: 0, sm: 6 } }}>
          <Typography
            variant="subtitle1"
            fontWeight={600}
            title={material.title || material.courseTitle}
            sx={{
              color: 'text.primary',
              lineHeight: 1.3,
              mb: 0.5,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {material.title || material.courseTitle}
          </Typography>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ fontWeight: 500 }}
          >
            {material.courseTitle} • {material.courseNo}
          </Typography>
        </Box>
      </Box>

      {/* Card Body */}
      <CardContent sx={{ flex: 1, pt: 0, pb: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
          <Avatar
            sx={{
              width: 24,
              height: 24,
              bgcolor: alpha(theme.palette.secondary.main, 0.1),
              color: 'secondary.main',
            }}
          >
            <PersonIcon sx={{ fontSize: 14 }} />
          </Avatar>
          <Typography variant="caption" color="text.secondary" noWrap>
            {material.uploadedBy?.name || 'Unknown'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <DateIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
          <Typography variant="caption" color="text.disabled">
            {formatDate(material.createdAt)}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
          <TagsIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
          <Typography variant="caption" color="text.disabled">
            {topicTagCount} tag{topicTagCount === 1 ? '' : 's'}{needsReview && ' • suggested, please check'}
          </Typography>
        </Box>
      </CardContent>

      {/* Card Actions */}
      <Box
        sx={{
          p: 2,
          pt: 1.5,
          borderTop: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          gap: 1,
          justifyContent: 'space-between',
          bgcolor: theme.palette.mode === 'dark'
            ? alpha(theme.palette.background.paper, 0.8)
            : alpha(theme.palette.grey[50], 0.5),
        }}
      >
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Tooltip title="Download">
            <IconButton
              size="small"
              color="primary"
              onClick={() => onDownload(material)}
              sx={{
                bgcolor: alpha(theme.palette.primary.main, 0.08),
                '&:hover': {
                  bgcolor: alpha(theme.palette.primary.main, 0.15),
                },
              }}
            >
              <DownloadIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Preview">
            <IconButton
              size="small"
              color="info"
              onClick={() => onView(material)}
              sx={{
                bgcolor: alpha(theme.palette.info.main, 0.08),
                '&:hover': {
                  bgcolor: alpha(theme.palette.info.main, 0.15),
                },
              }}
            >
              <ViewIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="View tags">
            <IconButton
              size="small"
              color="secondary"
              onClick={() => onViewTags(material)}
              sx={{
                bgcolor: alpha(theme.palette.secondary.main, 0.08),
                '&:hover': {
                  bgcolor: alpha(theme.palette.secondary.main, 0.15),
                },
              }}
            >
              <TagsIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
        
        {!isReadOnly && (
          <Box sx={{ display: 'flex', gap: 1 }}>
            {canEdit && (
              <Tooltip title="Edit">
                <IconButton
                  size="small"
                  color="warning"
                  onClick={() => onEdit(material)}
                  sx={{
                    bgcolor: alpha(theme.palette.warning.main, 0.08),
                    '&:hover': {
                      bgcolor: alpha(theme.palette.warning.main, 0.15),
                    },
                  }}
                >
                  <EditIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {canDelete && (
              <Tooltip title="Delete">
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => onDelete(material)}
                  sx={{
                    bgcolor: alpha(theme.palette.error.main, 0.08),
                    '&:hover': {
                      bgcolor: alpha(theme.palette.error.main, 0.15),
                    },
                  }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        )}
      </Box>
    </Card>
  );
};

export default MaterialCardItem;
