// SPDX-License-Identifier: MIT
import React from 'react';
import {
  Box,
  Typography,
  IconButton,
  Paper,
  Chip,
  Tooltip,
  Alert,
  alpha,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Card,
  CardContent,
  Stack,
  LinearProgress,
  Skeleton,
} from '@mui/material';
import {
  AutoAwesome as SuggestionIcon,
  Insights as InsightsIcon,
  Psychology as WeaknessIcon,
  Launch as OpenIcon,
  ThumbUp as HelpfulIcon,
  VisibilityOff as DismissIcon,
} from '@mui/icons-material';
import { describeActions } from '../../../utils/describeActions';
import DismissedMaterials from './DismissedMaterials';

const AdaptiveTutorPanel = ({
  theme,
  courses,
  selectedCourseId,
  onCourseChange,
  insights,
  explainability,
  loading,
  explainabilityLoading,
  error,
  helpfulIds,
  onOpenMaterial,
  onMarkHelpful,
  onDismiss,
  onRestore,
  onQuickCheck,
}) => {
  const weakTopics = insights?.weakTopics?.items || [];
  const recommendations = insights?.recommendations?.items || [];
  const globalDrivers = explainability?.recommendationExplainability?.globalDrivers || [];
  const increasedActions = explainability?.topContributingActions?.increasedMastery || [];
  const decreasedActions = explainability?.topContributingActions?.decreasedMastery || [];

  const weakColor = (score) => {
    if (score >= 0.75) return 'error';
    if (score >= 0.55) return 'warning';
    return 'default';
  };

  return (
    <Card
      elevation={0}
      sx={{
        mb: 2,
        borderRadius: 3,
        border: `1px solid ${theme.palette.divider}`,
        bgcolor: alpha(theme.palette.background.paper, 0.96),
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          px: 2,
          py: 1.25,
          borderBottom: `1px solid ${theme.palette.divider}`,
          background: `linear-gradient(120deg, ${alpha(theme.palette.primary.main, 0.1)} 0%, ${alpha(theme.palette.success.main, 0.08)} 100%)`,
        }}
      >
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.25} alignItems={{ xs: 'stretch', md: 'center' }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 220 }}>
            <InsightsIcon color="primary" fontSize="small" />
            <Typography variant="subtitle2" fontWeight={800}>
              Adaptive Tutor Recommendations
            </Typography>
          </Stack>

          <FormControl size="small" sx={{ minWidth: { xs: '100%', md: 320 } }}>
            <InputLabel id="adaptive-course-select">Course</InputLabel>
            <Select
              labelId="adaptive-course-select"
              value={selectedCourseId || ''}
              label="Course"
              onChange={(e) => onCourseChange(e.target.value)}
            >
              {courses.map((course) => (
                <MenuItem key={course._id} value={course._id}>
                  {course.courseNo} - {course.courseTitle}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </Box>

      <CardContent sx={{ p: 2 }}>
        {insights?.masterySummary && (
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
            <Chip
              size="small"
              label={`Mastery ${(insights.masterySummary.overallMastery * 100).toFixed(0)}%`}
              color="primary"
              variant="outlined"
            />
            <Chip
              size="small"
              label={`Risk Topics ${insights.masterySummary.highRiskTopics}`}
              color="warning"
              variant="outlined"
            />
            <Chip
              size="small"
              label={`Confidence ${(insights.masterySummary.averageConfidence * 100).toFixed(0)}%`}
              color="info"
              variant="outlined"
            />
          </Stack>
        )}

        {loading && (
          <Stack spacing={1} sx={{ mb: 1.5 }}>
            <LinearProgress sx={{ borderRadius: 2 }} />
            <Skeleton variant="rounded" height={32} />
            <Skeleton variant="rounded" height={32} />
          </Stack>
        )}

        {error && <Alert severity="warning" sx={{ mt: 1 }}>{error}</Alert>}
        {!loading && !error && courses.length === 0 && (
          <Alert severity="info" sx={{ mt: 1, borderRadius: 2 }}>
            Enroll in a course to unlock weak-topic insights and personalized recommendations.
          </Alert>
        )}

        {!loading && !error && selectedCourseId && (
          <Stack spacing={1.5}>
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75, fontWeight: 700 }}>
                Weak Topics To Focus On
              </Typography>
              <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                {weakTopics.length === 0 && (
                  <Chip size="small" label="No weak topics yet" variant="outlined" />
                )}
                {weakTopics.slice(0, 6).map((topic) => (
                  <Chip
                    key={topic.topicId}
                    size="small"
                    icon={<WeaknessIcon sx={{ fontSize: 14 }} />}
                    label={`${topic.topicId} • ${(topic.weaknessScore * 100).toFixed(0)}% weak`}
                    color={weakColor(Number(topic.weaknessScore || 0))}
                    variant="outlined"
                  />
                ))}
              </Stack>
            </Box>

            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75, fontWeight: 700 }}>
                Recommended Materials
              </Typography>
              <Stack spacing={1}>
                {recommendations.length === 0 && (
                  <Alert severity="info" sx={{ borderRadius: 2 }}>No recommendations yet for this course.</Alert>
                )}
                {recommendations.slice(0, 3).map((rec, index) => (
                  <Paper
                    key={`${rec.topicId}-${rec.materialId}`}
                    variant="outlined"
                    sx={{
                      p: 1.2,
                      borderRadius: 2,
                      borderColor: alpha(theme.palette.primary.main, 0.2),
                      bgcolor: alpha(theme.palette.background.default, 0.5),
                    }}
                  >
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'flex-start', sm: 'center' }}>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.25 }}>
                          <Chip size="small" label={`#${index + 1}`} color="primary" variant="filled" sx={{ height: 20, fontSize: '0.7rem' }} />
                          <Typography variant="body2" fontWeight={700} noWrap>
                            {rec.title}
                          </Typography>
                        </Stack>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          Topic: {rec.topicId} • Match: {(Number(rec.score || 0) * 100).toFixed(0)}%
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {rec.reason}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={0.5}>
                        <Tooltip title="Open material">
                          <IconButton size="small" onClick={() => onOpenMaterial(rec)}>
                            <OpenIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Mark helpful">
                          <IconButton
                            size="small"
                            color={helpfulIds.has(String(rec.materialId)) ? 'success' : 'default'}
                            onClick={() => onMarkHelpful(rec)}
                          >
                            <HelpfulIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Dismiss">
                          <IconButton size="small" onClick={() => onDismiss(rec)}>
                            <DismissIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Quick check">
                          <IconButton size="small" color="primary" onClick={() => onQuickCheck(rec)}>
                            <SuggestionIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </Stack>
                  </Paper>
                ))}
              </Stack>
              <DismissedMaterials materials={insights?.recommendations?.dismissed} onRestore={onRestore} />
            </Box>

            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75, fontWeight: 700 }}>
                Why These Recommendations
              </Typography>
              {explainabilityLoading ? (
                <LinearProgress sx={{ borderRadius: 2 }} />
              ) : (
                <Stack spacing={1}>
                  <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                    {globalDrivers.length === 0 && (
                      <Chip size="small" variant="outlined" label="Shown when your lowest topics have materials" />
                    )}
                    {globalDrivers.slice(0, 3).map((driver) => (
                      <Chip
                        key={driver.driver}
                        size="small"
                        variant="outlined"
                        label={`${driver.driver} • ${(Number(driver.meanContribution || 0) * 100).toFixed(1)}%`}
                      />
                    ))}
                  </Stack>
                  <Paper variant="outlined" sx={{ p: 1, borderRadius: 2, bgcolor: alpha(theme.palette.success.main, 0.05) }}>
                    <Typography variant="caption" color="success.dark" sx={{ display: 'block' }}>
                      Raised your mastery: {describeActions(increasedActions)}
                    </Typography>
                  </Paper>
                  <Paper variant="outlined" sx={{ p: 1, borderRadius: 2, bgcolor: alpha(theme.palette.warning.main, 0.08) }}>
                    <Typography variant="caption" color="warning.dark" sx={{ display: 'block' }}>
                      Lowered your mastery: {describeActions(decreasedActions)}
                    </Typography>
                  </Paper>
                </Stack>
              )}
            </Box>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
};

export default AdaptiveTutorPanel;
