// SPDX-License-Identifier: MIT
/**
 * CourseStream Page — Notice & Discussion
 *
 * Tabs:
 *   Notice   — Teacher/admin posts announcements with attachments/links.
 *              All enrolled users can comment (edit own comments).
 *   Discussion — Any enrolled user can open a question thread (with attachments).
 *                Anyone enrolled can reply. Teacher/author can mark solved.
 */
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Box, Typography, Button, Chip, Paper, alpha, useTheme, Tab, Tabs } from '@mui/material';
import {
  Campaign as NoticeIcon,
  ArrowBack as BackIcon,
  People as PeopleIcon,
  School as SchoolIcon,
  Person as PersonIcon,
  Forum as DiscussionIcon,
  Assignment as AssignmentNavIcon,
  Quiz as QuizNavIcon,
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import { useAuth } from '../../hooks';
import { announcementService } from '../../services';
import { LoadingSpinner } from '../../components';
import NoticeTab from './courseStream/NoticeTab';
import DiscussionTab from './courseStream/DiscussionTab';

// =============================================================================
// MAIN PAGE
// =============================================================================

const CourseStream = () => {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const theme = useTheme();

  const [course, setCourse] = useState(null);
  const [isLoadingCourse, setIsLoadingCourse] = useState(true);
  const [activeTab, setActiveTab] = useState(0);

  useEffect(() => {
    const loadCourse = async () => {
      try {
        const data = await announcementService.getAnnouncementsByCourse(courseId, { page: 1, limit: 1 });
        if (data.course) setCourse(data.course);
      } catch (error) {
        if (error.response?.status === 403) {
          toast.error('Access denied');
          navigate(-1);
        }
      } finally { setIsLoadingCourse(false); }
    };
    loadCourse();
  }, [courseId, navigate]);

  if (isLoadingCourse) return <LoadingSpinner message="Loading course..." />;

  return (
    <Box className="fade-in" sx={{ maxWidth: 820, mx: 'auto', pb: 4 }}>
      <Button startIcon={<BackIcon />} onClick={() => navigate(-1)} size="small" sx={{ mb: 2, color: 'text.secondary', textTransform: 'none' }}>
        Back
      </Button>

      {course && (
        <Paper
          elevation={0}
          sx={{
            p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', mb: 3,
            background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.06)}, ${alpha(theme.palette.secondary.main, 0.04)})`,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
            <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: alpha(theme.palette.primary.main, 0.1), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <SchoolIcon sx={{ fontSize: 32, color: 'primary.main' }} />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.5 }}>
                <Chip label={course.courseNo} size="small" color="primary" variant="outlined" sx={{ fontWeight: 700 }} />
                {course.department && <Chip label={course.department} size="small" variant="outlined" />}
                {course.semester && <Chip label={`Sem ${course.semester}`} size="small" variant="outlined" />}
              </Box>
              <Typography variant="h5" fontWeight={700} gutterBottom>{course.courseTitle}</Typography>
              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                {course.createdBy && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <PersonIcon fontSize="small" color="action" />
                    <Typography variant="body2" color="text.secondary">{course.createdBy.name}</Typography>
                  </Box>
                )}
                {course.enrollmentCount !== undefined && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <PeopleIcon fontSize="small" color="action" />
                    <Typography variant="body2" color="text.secondary">
                      {course.enrollmentCount} student{course.enrollmentCount !== 1 ? 's' : ''}
                    </Typography>
                  </Box>
                )}
              </Box>
            </Box>
          </Box>
        </Paper>
      )}

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3, display: 'flex', alignItems: 'center' }}>
        <Tabs
          value={activeTab}
          onChange={(_, v) => setActiveTab(v)}
          sx={{ flex: 1, '& .MuiTab-root': { fontWeight: 600, textTransform: 'none', minHeight: 48 } }}
        >
          <Tab icon={<NoticeIcon />} iconPosition="start" label="Notice" />
          <Tab icon={<DiscussionIcon />} iconPosition="start" label="Discussion" />
        </Tabs>
        <Button
          startIcon={<AssignmentNavIcon />}
          variant="outlined"
          size="small"
          sx={{ ml: 1, textTransform: 'none', whiteSpace: 'nowrap' }}
          onClick={() => navigate(`/${user?.role}/courses/${courseId}/assignments`)}
        >
          Assignments
        </Button>
        <Button
          startIcon={<QuizNavIcon />}
          variant="outlined"
          size="small"
          sx={{ ml: 1, textTransform: 'none', whiteSpace: 'nowrap' }}
          onClick={() => navigate(`/${user?.role}/courses/${courseId}/quizzes`)}
        >
          Quizzes
        </Button>
      </Box>

      {activeTab === 0 && (
        <NoticeTab
          courseId={courseId}
          course={course}
          currentUserId={user?._id}
          currentUserRole={user?.role}
        />
      )}
      {activeTab === 1 && (
        <DiscussionTab
          courseId={courseId}
          course={course}
          currentUserId={user?._id}
          currentUserRole={user?.role}
        />
      )}
    </Box>
  );
};

export default CourseStream;
