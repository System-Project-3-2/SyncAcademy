// SPDX-License-Identifier: MIT
import React, { useMemo } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Container, Typography, Button, Grid, Paper, useTheme, alpha } from '@mui/material';
import {
  ArrowForward as ArrowForwardIcon,
  CheckCircle as CheckIcon,
  Forum,
  LibraryBooks,
} from '@mui/icons-material';
import { useTheme as useAppTheme } from '../../hooks/useTheme';

// ══════════════════════════════════════════════════════════════════════
// HERO SECTION
// ══════════════════════════════════════════════════════════════════════
const HeroSection = ({ heroStats }) => {
  const { isDark } = useAppTheme();
  const theme = useTheme();

  const statItems = useMemo(
    () => [
      { value: heroStats.materials.toLocaleString(), label: 'Study Materials' },
      { value: heroStats.students.toLocaleString(), label: 'Students' },
      { value: heroStats.teachers.toLocaleString(), label: 'Teachers' },
    ],
    [heroStats]
  );

  return (
    <Box
      id="home"
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        pt: { xs: 10, md: 8 },
        pb: { xs: 8, md: 10 },
        background: isDark
          ? 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #1e40af 100%)'
          : 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 50%, #60a5fa 100%)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Background decorations */}
      <Box
        sx={{
          position: 'absolute',
          top: '10%',
          right: '-5%',
          width: { xs: 200, md: 400 },
          height: { xs: 200, md: 400 },
          borderRadius: '50%',
          background: alpha('#ffffff', 0.05),
          filter: 'blur(60px)',
        }}
      />
      <Box
        sx={{
          position: 'absolute',
          bottom: '10%',
          left: '-5%',
          width: { xs: 150, md: 300 },
          height: { xs: 150, md: 300 },
          borderRadius: '50%',
          background: alpha('#8b5cf6', 0.1),
          filter: 'blur(60px)',
        }}
      />

      <Container maxWidth={false} sx={{ maxWidth: 1920, mx: 'auto' }}>
        <Grid container spacing={4} alignItems="center">
          <Grid item xs={12} md={6}>
            <Box sx={{ color: 'white' }}>
              <Typography
                variant="overline"
                sx={{
                  display: 'inline-block',
                  px: 2,
                  py: 0.5,
                  mb: 2,
                  borderRadius: 2,
                  bgcolor: alpha('#ffffff', 0.15),
                  fontWeight: 600,
                  letterSpacing: '0.1em',
                }}
              >
                🎓 Academic Excellence Platform
              </Typography>

              <Typography
                variant="h2"
                component="h1"
                sx={{
                  fontWeight: 800,
                  fontSize: { xs: '2.5rem', sm: '3rem', md: '3.5rem' },
                  lineHeight: 1.1,
                  mb: 2,
                  letterSpacing: '-0.02em',
                }}
              >
                Empower Your
                <br />
                <Box
                  component="span"
                  sx={{
                    background: 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%)',
                    backgroundClip: 'text',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  }}
                >
                  Academic Journey
                </Box>
              </Typography>

              <Typography
                variant="h6"
                sx={{
                  fontWeight: 400,
                  mb: 4,
                  opacity: 0.9,
                  lineHeight: 1.6,
                  maxWidth: 500,
                }}
              >
                A comprehensive platform connecting students, teachers, and administrators.
                Use RAG-powered tutoring, AI quiz generation, enrollment workflows, and actionable analytics.
              </Typography>

              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                <Button
                  component={RouterLink}
                  to="/register"
                  variant="contained"
                  size="large"
                  endIcon={<ArrowForwardIcon />}
                  sx={{
                    bgcolor: 'white',
                    color: 'primary.dark',
                    fontWeight: 700,
                    px: 4,
                    py: 1.5,
                    '&:hover': {
                      bgcolor: alpha('#ffffff', 0.9),
                      boxShadow: '0 8px 25px rgba(0,0,0,0.15)',
                    },
                  }}
                >
                  Get Started Free
                </Button>
                <Button
                  component={RouterLink}
                  to="/login"
                  variant="outlined"
                  size="large"
                  sx={{
                    borderColor: 'white',
                    color: 'white',
                    fontWeight: 600,
                    px: 4,
                    py: 1.5,
                    '&:hover': {
                      bgcolor: alpha('#ffffff', 0.1),
                      borderColor: 'white',
                    },
                  }}
                >
                  Sign In
                </Button>
              </Box>

              {/* Stats */}
              <Box sx={{ display: 'flex', gap: 4, mt: 5, flexWrap: 'wrap' }}>
                {statItems.map((stat) => (
                  <Box key={stat.label}>
                    <Typography variant="h4" fontWeight={800}>
                      {stat.value}
                    </Typography>
                    <Typography variant="body2" sx={{ opacity: 0.8 }}>
                      {stat.label}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>
          </Grid>

          <Grid item xs={12} md={6}>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                position: 'relative',
              }}
            >
              {/* Illustration placeholder - Academic themed cards */}
              <Box
                sx={{
                  position: 'relative',
                  width: '100%',
                  maxWidth: 450,
                }}
              >
                {/* Main card */}
                <Paper
                  elevation={20}
                  sx={{
                    p: 3,
                    borderRadius: 3,
                    bgcolor: isDark ? '#1e293b' : 'white',
                    transform: 'rotate(-2deg)',
                    transition: 'transform 0.3s ease',
                    '&:hover': { transform: 'rotate(0deg) scale(1.02)' },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                    <Box
                      sx={{
                        width: 48,
                        height: 48,
                        borderRadius: 2,
                        bgcolor: 'primary.main',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white',
                      }}
                    >
                      <LibraryBooks />
                    </Box>
                    <Box>
                      <Typography variant="h6" fontWeight={700} color="text.primary">
                        Course Materials
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Access anywhere, anytime
                      </Typography>
                    </Box>
                  </Box>
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    {['PDF', 'DOCX', 'PPTX'].map((type) => (
                      <Box
                        key={type}
                        sx={{
                          px: 1.5,
                          py: 0.5,
                          borderRadius: 1,
                          bgcolor: alpha(theme.palette.primary.main, 0.1),
                          color: 'primary.main',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                        }}
                      >
                        {type}
                      </Box>
                    ))}
                  </Box>
                </Paper>

                {/* Floating card 1 */}
                <Paper
                  elevation={10}
                  sx={{
                    position: 'absolute',
                    top: -20,
                    right: -20,
                    p: 2,
                    borderRadius: 2,
                    bgcolor: isDark ? '#1e293b' : 'white',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                  }}
                >
                  <Box
                    sx={{
                      width: 36,
                      height: 36,
                      borderRadius: '50%',
                      bgcolor: 'success.main',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'white',
                    }}
                  >
                    <CheckIcon fontSize="small" />
                  </Box>
                  <Typography variant="body2" fontWeight={600} color="text.primary">
                    Smart Search
                  </Typography>
                </Paper>

                {/* Floating card 2 */}
                <Paper
                  elevation={10}
                  sx={{
                    position: 'absolute',
                    bottom: -10,
                    left: -20,
                    p: 2,
                    borderRadius: 2,
                    bgcolor: isDark ? '#1e293b' : 'white',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                  }}
                >
                  <Box
                    sx={{
                      width: 36,
                      height: 36,
                      borderRadius: '50%',
                      bgcolor: 'secondary.main',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'white',
                    }}
                  >
                    <Forum fontSize="small" />
                  </Box>
                  <Typography variant="body2" fontWeight={600} color="text.primary">
                    Instant Feedback
                  </Typography>
                </Paper>
              </Box>
            </Box>
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
};

export default HeroSection;
