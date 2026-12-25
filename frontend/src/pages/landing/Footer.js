// SPDX-License-Identifier: MIT
import React from 'react';
import { Box, Container, Typography, Grid } from '@mui/material';
import { School as SchoolIcon } from '@mui/icons-material';
import { useTheme as useAppTheme } from '../../hooks/useTheme';

// ══════════════════════════════════════════════════════════════════════
// FOOTER
// ══════════════════════════════════════════════════════════════════════
const Footer = () => {
  const { isDark } = useAppTheme();

  return (
    <Box
      component="footer"
      sx={{
        py: 4,
        bgcolor: isDark ? '#0f172a' : '#1e293b',
        color: 'white',
      }}
    >
      <Container maxWidth={false} sx={{ maxWidth: 1920, mx: 'auto' }}>
        <Grid container spacing={4} alignItems="center">
          <Grid item xs={12} md={4}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <SchoolIcon />
              <Typography variant="h6" fontWeight={700}>
                SyncAcademy
              </Typography>
            </Box>
            <Typography variant="body2" sx={{ opacity: 0.7 }}>
              Empowering academic excellence through technology.
            </Typography>
          </Grid>

          <Grid item xs={12} md={4}>
            <Box sx={{ display: 'flex', justifyContent: { xs: 'flex-start', md: 'center' }, gap: 3 }}>
              {['About', 'Privacy', 'Terms'].map((link) => (
                <Typography
                  key={link}
                  variant="body2"
                  sx={{
                    cursor: 'pointer',
                    opacity: 0.7,
                    '&:hover': { opacity: 1 },
                    transition: 'opacity 0.2s',
                  }}
                >
                  {link}
                </Typography>
              ))}
            </Box>
          </Grid>

          <Grid item xs={12} md={4}>
            <Typography
              variant="body2"
              sx={{
                opacity: 0.7,
                textAlign: { xs: 'left', md: 'right' },
              }}
            >
              © {new Date().getFullYear()} SyncAcademy. All rights reserved.
            </Typography>
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
};

export default Footer;
