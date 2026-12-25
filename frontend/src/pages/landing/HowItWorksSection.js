// SPDX-License-Identifier: MIT
import React from 'react';
import { Box, Container, Typography, Grid, Paper, alpha } from '@mui/material';
import { School, Work, AdminPanelSettings } from '@mui/icons-material';
import { useTheme as useAppTheme } from '../../hooks/useTheme';

// ══════════════════════════════════════════════════════════════════════
// HOW IT WORKS SECTION
// ══════════════════════════════════════════════════════════════════════
const HowItWorksSection = () => {
  const { isDark } = useAppTheme();

  const roles = [
    {
      role: 'Students',
      icon: <School sx={{ fontSize: 40 }} />,
      color: '#3b82f6',
      steps: [
        'Register with your academic email',
        'Enroll in your courses',
        'Learn with RAG tutor and semantic material search',
        'Track progress with dashboard analytics',
      ],
    },
    {
      role: 'Teachers',
      icon: <Work sx={{ fontSize: 40 }} />,
      color: '#8b5cf6',
      steps: [
        'Create your teacher account',
        'Upload course materials (PDF, DOCX, PPTX)',
        'Generate assessments with AI quiz generator',
        'Monitor class analytics and learning trends',
      ],
    },
    {
      role: 'Administrators',
      icon: <AdminPanelSettings sx={{ fontSize: 40 }} />,
      color: '#ef4444',
      steps: [
        'Manage all users and roles',
        'Oversee courses and enrollments',
        'Maintain platform-wide materials and communication',
        'Review system-wide analytics and activity',
      ],
    },
  ];

  return (
    <Box
      id="how-it-works"
      sx={{
        py: { xs: 8, md: 12 },
        bgcolor: isDark ? alpha('#1e293b', 0.5) : alpha('#f1f5f9', 0.5),
      }}
    >
      <Container maxWidth={false} sx={{ maxWidth: 1920, mx: 'auto' }}>
        <Box sx={{ textAlign: 'center', mb: 8 }}>
          <Typography
            variant="overline"
            sx={{
              color: 'secondary.main',
              fontWeight: 700,
              letterSpacing: '0.1em',
            }}
          >
            How It Works
          </Typography>
          <Typography
            variant="h3"
            sx={{
              fontWeight: 800,
              mb: 2,
              color: 'text.primary',
            }}
          >
            Simple for Everyone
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
            Clear workflows designed for each role in the academic ecosystem.
          </Typography>
        </Box>

        <Grid container spacing={4}>
          {roles.map((item) => (
            <Grid item xs={12} md={4} key={item.role}>
              <Paper
                elevation={0}
                sx={{
                  p: 4,
                  height: '100%',
                  borderRadius: 3,
                  bgcolor: 'background.paper',
                  border: '1px solid',
                  borderColor: 'divider',
                  transition: 'all 0.3s ease',
                  '&:hover': {
                    borderColor: item.color,
                  },
                }}
              >
                <Box
                  sx={{
                    width: 72,
                    height: 72,
                    borderRadius: 3,
                    bgcolor: alpha(item.color, 0.1),
                    color: item.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    mb: 3,
                  }}
                >
                  {item.icon}
                </Box>
                <Typography variant="h5" fontWeight={700} gutterBottom color="text.primary">
                  {item.role}
                </Typography>
                <Box sx={{ mt: 2 }}>
                  {item.steps.map((step, idx) => (
                    <Box
                      key={idx}
                      sx={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 1.5,
                        mb: 1.5,
                      }}
                    >
                      <Box
                        sx={{
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
                          bgcolor: alpha(item.color, 0.1),
                          color: item.color,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          flexShrink: 0,
                        }}
                      >
                        {idx + 1}
                      </Box>
                      <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                        {step}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Paper>
            </Grid>
          ))}
        </Grid>
      </Container>
    </Box>
  );
};

export default HowItWorksSection;
