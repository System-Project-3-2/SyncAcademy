// SPDX-License-Identifier: MIT
import React from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  IconButton,
  Tooltip,
  Chip,
  alpha,
  useTheme,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  School as CourseIcon,
  LibraryBooks as MaterialsIcon,
  CalendarToday as SemesterIcon,
  Business as DepartmentIcon,
  Person as PersonIcon,
  People as PeopleIcon,
  PersonAdd as PersonAddIcon,
  ContentCopy as CopyIcon,
  Key as KeyIcon,
  Forum as StreamIcon,
} from '@mui/icons-material';
import toast from 'react-hot-toast';

// Course Card Component
const CourseCard = ({ course, onEdit, onDelete, onViewStudents, onViewStream, onInvite, canEdit, canDelete }) => {
  const theme = useTheme();

  return (
    <Card
      elevation={0}
      sx={{
        height: '100%',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 3,
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        display: 'flex',
        flexDirection: 'column',
        '&:hover': {
          borderColor: 'primary.main',
          transform: 'translateY(-4px)',
          boxShadow: `0 12px 24px ${alpha(theme.palette.primary.main, 0.15)}`,
        },
      }}
    >
      <CardContent sx={{ flex: 1, p: 2.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, mb: 2 }}>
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
            <CourseIcon sx={{ fontSize: 28, color: 'primary.main' }} />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" fontWeight={600} noWrap>
              {course.courseTitle}
            </Typography>
            <Typography variant="body2" color="text.secondary" fontWeight={500}>
              {course.courseNo}
            </Typography>
          </Box>
        </Box>

        {course.description && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{
              mb: 2,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {course.description}
          </Typography>
        )}

        {/* Course Code (Secret Enrollment Key) */}
        {course.courseCode && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              mb: 1.5,
              p: 1,
              borderRadius: 1.5,
              bgcolor: alpha(theme.palette.warning.main, 0.06),
              border: '1px dashed',
              borderColor: alpha(theme.palette.warning.main, 0.3),
            }}
          >
            <KeyIcon sx={{ fontSize: 14, color: 'warning.main' }} />
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              Enrollment Code:
            </Typography>
            <Typography
              variant="caption"
              sx={{ fontFamily: 'monospace', fontWeight: 700, letterSpacing: 1 }}
            >
              {course.courseCode}
            </Typography>
            <Tooltip title="Copy enrollment code">
              <IconButton
                size="small"
                onClick={(e) => {
                  e.stopPropagation();
                  navigator.clipboard.writeText(course.courseCode);
                  toast.success('Enrollment code copied!');
                }}
                sx={{ ml: 'auto', p: 0.5 }}
              >
                <CopyIcon sx={{ fontSize: 14 }} />
              </IconButton>
            </Tooltip>
          </Box>
        )}

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {course.department && (
            <Chip
              icon={<DepartmentIcon sx={{ fontSize: 14 }} />}
              label={course.department}
              size="small"
              variant="outlined"
              sx={{ borderRadius: 1.5 }}
            />
          )}
          {course.semester && (
            <Chip
              icon={<SemesterIcon sx={{ fontSize: 14 }} />}
              label={`Sem ${course.semester}`}
              size="small"
              variant="outlined"
              sx={{ borderRadius: 1.5 }}
            />
          )}
          <Chip
            icon={<MaterialsIcon sx={{ fontSize: 14 }} />}
            label={`${course.materialCount || 0} materials`}
            size="small"
            color="primary"
            variant="outlined"
            sx={{ borderRadius: 1.5 }}
          />
        </Box>

        {course.createdBy && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1.5 }}>
            <PersonIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
            <Typography variant="caption" color="text.disabled">
              {course.createdBy.name}
            </Typography>
          </Box>
        )}
      </CardContent>

      {(canEdit || canDelete) && (
        <Box
          sx={{
            p: 2,
            pt: 1.5,
            borderTop: '1px solid',
            borderColor: 'divider',
            display: 'flex',
            gap: 1,
            justifyContent: 'flex-end',
          }}
        >
          {onInvite && (
            <Tooltip title="Invite Co-Teacher">
              <IconButton
                size="small"
                color="success"
                onClick={() => onInvite(course)}
                sx={{
                  bgcolor: alpha(theme.palette.success.main, 0.08),
                  '&:hover': { bgcolor: alpha(theme.palette.success.main, 0.15) },
                }}
              >
                <PersonAddIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {onViewStudents && (
            <Tooltip title="View Enrolled Students">
              <IconButton
                size="small"
                color="info"
                onClick={() => onViewStudents(course)}
                sx={{
                  bgcolor: alpha(theme.palette.info.main, 0.08),
                  '&:hover': { bgcolor: alpha(theme.palette.info.main, 0.15) },
                }}
              >
                <PeopleIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {onViewStream && (
            <Tooltip title="View Notice & Discussion">
              <IconButton
                size="small"
                color="secondary"
                onClick={() => onViewStream(course)}
                sx={{
                  bgcolor: alpha(theme.palette.secondary.main, 0.08),
                  '&:hover': { bgcolor: alpha(theme.palette.secondary.main, 0.15) },
                }}
              >
                <StreamIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {canEdit && (
            <Tooltip title="Edit Course">
              <IconButton
                size="small"
                color="warning"
                onClick={() => onEdit(course)}
                sx={{
                  bgcolor: alpha(theme.palette.warning.main, 0.08),
                  '&:hover': { bgcolor: alpha(theme.palette.warning.main, 0.15) },
                }}
              >
                <EditIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {canDelete && (
            <Tooltip title="Delete Course">
              <IconButton
                size="small"
                color="error"
                onClick={() => onDelete(course)}
                sx={{
                  bgcolor: alpha(theme.palette.error.main, 0.08),
                  '&:hover': { bgcolor: alpha(theme.palette.error.main, 0.15) },
                }}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      )}
    </Card>
  );
};

export default CourseCard;
