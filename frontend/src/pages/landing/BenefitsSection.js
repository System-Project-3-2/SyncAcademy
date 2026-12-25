// SPDX-License-Identifier: MIT
import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Container, Typography, Button, Grid, Paper, useTheme, alpha } from '@mui/material';
import {
  Analytics as AnalyticsIcon,
  ArrowForward as ArrowForwardIcon,
  AutoAwesome,
  SupportAgent,
  AppRegistration as EnrollmentIcon,
} from '@mui/icons-material';
import { useTheme as useAppTheme } from '../../hooks/useTheme';

// ══════════════════════════════════════════════════════════════════════
// BENEFITS SECTION
// ══════════════════════════════════════════════════════════════════════
const BenefitsSection = () => {
  const { isDark } = useAppTheme();
  const theme = useTheme();

  const benefits = [
    {
      icon: <SupportAgent />,
      title: 'Contextual AI Help',
      description: 'RAG chatbot responses stay aligned with actual course materials.',
    },
    {
      icon: <AnalyticsIcon />,
      title: 'Clear Performance Insights',
      description: 'Spider-chart dashboards make strengths and gaps immediately visible.',
    },
    {
      icon: <AutoAwesome />,
      title: 'Faster Assessment Creation',
      description: 'AI quiz generation reduces manual preparation workload for teachers.',
    },
    {
      icon: <EnrollmentIcon />,
      title: 'Smooth Course Participation',
      description: 'Enrollment and course access flows keep learning organized from day one.',
    },
  ];

  return (
    <Box
      id="benefits"
      sx={{
        py: { xs: 8, md: 12 },
        bgcolor: 'background.default',
      }}
    >
      <Container maxWidth={false} sx={{ maxWidth: 1920, mx: 'auto' }}>
        <Grid container spacing={6} alignItems="center">
          <Grid item xs={12} md={5}>
            <Typography
              variant="overline"
              sx={{
                color: 'success.main',
                fontWeight: 700,
                letterSpacing: '0.1em',
              }}
            >
              Benefits
            </Typography>
            <Typography
              variant="h3"
              sx={{
                fontWeight: 800,
                mb: 2,
                color: 'text.primary',
              }}
            >
              Why Students Love Us
            </Typography>
            <Typography
              variant="body1"
              sx={{
                color: 'text.secondary',
                mb: 4,
                lineHeight: 1.8,
              }}
            >
              SyncAcademy transforms how you access academic resources and communicate with educators. 
              Experience a streamlined, modern approach to academic support.
            </Typography>
            <Button
              component={RouterLink}
              to="/register"
              variant="contained"
              size="large"
              endIcon={<ArrowForwardIcon />}
              sx={{ fontWeight: 600 }}
            >
              Join Now
            </Button>
          </Grid>

          <Grid item xs={12} md={7}>
            <Grid container spacing={2}>
              {benefits.map((benefit, index) => (
                <Grid item xs={12} sm={6} key={benefit.title}>
                  <Paper
                    elevation={0}
                    sx={{
                      p: 3,
                      borderRadius: 2,
                      bgcolor: isDark ? alpha('#1e293b', 0.5) : alpha('#f8fafc', 1),
                      border: '1px solid',
                      borderColor: 'divider',
                      display: 'flex',
                      gap: 2,
                      transition: 'all 0.2s ease',
                      '&:hover': {
                        borderColor: 'primary.main',
                      },
                    }}
                  >
                    <Box
                      sx={{
                        width: 44,
                        height: 44,
                        borderRadius: 2,
                        bgcolor: alpha(theme.palette.primary.main, 0.1),
                        color: 'primary.main',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {benefit.icon}
                    </Box>
                    <Box>
                      <Typography variant="subtitle1" fontWeight={700} color="text.primary">
                        {benefit.title}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {benefit.description}
                      </Typography>
                    </Box>
                  </Paper>
                </Grid>
              ))}
            </Grid>
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
};

export default BenefitsSection;
