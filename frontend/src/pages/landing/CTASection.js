// SPDX-License-Identifier: MIT
import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Container, Typography, Button, alpha } from '@mui/material';
import { useTheme as useAppTheme } from '../../hooks/useTheme';

// ══════════════════════════════════════════════════════════════════════
// CTA SECTION
// ══════════════════════════════════════════════════════════════════════
const CTASection = () => {
  const { isDark } = useAppTheme();

  return (
    <Box
      sx={{
        py: { xs: 8, md: 10 },
        background: isDark
          ? 'linear-gradient(135deg, #1e3a8a 0%, #7c3aed 100%)'
          : 'linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Background decoration */}
      <Box
        sx={{
          position: 'absolute',
          top: '-50%',
          right: '-10%',
          width: 400,
          height: 400,
          borderRadius: '50%',
          background: alpha('#ffffff', 0.05),
        }}
      />

      <Container maxWidth={false} sx={{ maxWidth: 1920, mx: 'auto' }}>
        <Box sx={{ textAlign: 'center', color: 'white', position: 'relative' }}>
          <Typography
            variant="h3"
            sx={{
              fontWeight: 800,
              mb: 2,
              fontSize: { xs: '2rem', md: '2.75rem' },
            }}
          >
            Ready to Excel in Your Studies?
          </Typography>
          <Typography
            variant="h6"
            sx={{
              mb: 4,
              opacity: 0.9,
              fontWeight: 400,
              maxWidth: 500,
              mx: 'auto',
            }}
          >
            Join thousands of students and educators already using SyncAcademy.
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2, flexWrap: 'wrap' }}>
            <Button
              component={RouterLink}
              to="/register"
              variant="contained"
              size="large"
              sx={{
                bgcolor: 'white',
                color: 'primary.dark',
                fontWeight: 700,
                px: 4,
                py: 1.5,
                '&:hover': {
                  bgcolor: alpha('#ffffff', 0.9),
                },
              }}
            >
              Create Free Account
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
        </Box>
      </Container>
    </Box>
  );
};

export default CTASection;
