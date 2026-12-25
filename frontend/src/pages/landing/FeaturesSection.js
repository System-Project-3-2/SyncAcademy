// SPDX-License-Identifier: MIT
import React from 'react';
import { Box, Container, Typography, Grid, Paper, alpha } from '@mui/material';
import {
  Search as SearchIcon,
  Analytics as AnalyticsIcon,
  SmartToy as SmartToyIcon,
  Security as SecurityIcon,
  AutoAwesome,
  AppRegistration as EnrollmentIcon,
} from '@mui/icons-material';
import { useTheme as useAppTheme } from '../../hooks/useTheme';

// ══════════════════════════════════════════════════════════════════════
// FEATURES SECTION
// ══════════════════════════════════════════════════════════════════════
const FeaturesSection = () => {
  const { isDark } = useAppTheme();

  const features = [
    {
      icon: <SmartToyIcon sx={{ fontSize: 32 }} />,
      title: 'RAG Tutor Chatbot',
      description: 'Ask questions and get contextual answers grounded in your uploaded course materials.',
      color: '#3b82f6',
    },
    {
      icon: <AnalyticsIcon sx={{ fontSize: 32 }} />,
      title: 'Spider Chart Analytics',
      description: 'Track quiz and assignment performance using visual spider-chart analytics in dashboards.',
      color: '#8b5cf6',
    },
    {
      icon: <AutoAwesome sx={{ fontSize: 32 }} />,
      title: 'AI Quiz Generator',
      description: 'Generate high-quality quiz questions from your course content to accelerate assessment creation.',
      color: '#10b981',
    },
    {
      icon: <EnrollmentIcon sx={{ fontSize: 32 }} />,
      title: 'Course Enrollment',
      description: 'Students can join courses with enrollment flows while teachers manage rosters efficiently.',
      color: '#f59e0b',
    },
    {
      icon: <SearchIcon sx={{ fontSize: 32 }} />,
      title: 'Semantic Search',
      description: 'Find precise study resources with AI-powered semantic retrieval across all materials.',
      color: '#ef4444',
    },
    {
      icon: <SecurityIcon sx={{ fontSize: 32 }} />,
      title: 'Secure Access',
      description: 'Protected authentication with role-based permissions and data security.',
      color: '#06b6d4',
    },
  ];

  return (
    <Box
      id="features"
      sx={{
        py: { xs: 8, md: 12 },
        bgcolor: 'background.default',
      }}
    >
      <Container maxWidth={false} sx={{ maxWidth: 1920, mx: 'auto' }}>
        <Box sx={{ textAlign: 'center', mb: 8 }}>
          <Typography
            variant="overline"
            sx={{
              color: 'primary.main',
              fontWeight: 700,
              letterSpacing: '0.1em',
            }}
          >
            Features
          </Typography>
          <Typography
            variant="h3"
            sx={{
              fontWeight: 800,
              mb: 2,
              color: 'text.primary',
            }}
          >
            Everything You Need
          </Typography>
          <Typography
            variant="h6"
            sx={{
              color: 'text.secondary',
              maxWidth: 600,
              mx: 'auto',
              fontWeight: 400,
            }}
          >
            Powerful tools designed to enhance your academic experience and streamline collaboration.
          </Typography>
        </Box>

        <Grid container spacing={3}>
          {features.map((feature, index) => (
            <Grid item xs={12} sm={6} md={4} key={feature.title}>
              <Paper
                elevation={0}
                sx={{
                  p: 3,
                  height: '100%',
                  borderRadius: 3,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                  transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                  '&:hover': {
                    transform: 'translateY(-4px)',
                    boxShadow: isDark
                      ? `0 20px 40px ${alpha('#000', 0.3)}`
                      : `0 20px 40px ${alpha('#000', 0.1)}`,
                    borderColor: feature.color,
                  },
                }}
              >
                <Box
                  sx={{
                    width: 56,
                    height: 56,
                    borderRadius: 2,
                    bgcolor: alpha(feature.color, 0.1),
                    color: feature.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    mb: 2,
                  }}
                >
                  {feature.icon}
                </Box>
                <Typography variant="h6" fontWeight={700} gutterBottom color="text.primary">
                  {feature.title}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.7 }}>
                  {feature.description}
                </Typography>
              </Paper>
            </Grid>
          ))}
        </Grid>
      </Container>
    </Box>
  );
};

export default FeaturesSection;
