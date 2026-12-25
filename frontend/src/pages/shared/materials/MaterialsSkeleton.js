// SPDX-License-Identifier: MIT
import React from 'react';
import { Box, Grid, Paper, Skeleton } from '@mui/material';

// Loading Skeleton Component
const MaterialsSkeleton = () => (
  <Box>
    {[1, 2].map((i) => (
      <Paper key={i} sx={{ mb: 2, p: 2, borderRadius: 3, bgcolor: 'background.paper' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
          <Skeleton variant="rounded" width={56} height={56} />
          <Box sx={{ flex: 1 }}>
            <Skeleton variant="text" width="60%" height={28} />
            <Skeleton variant="text" width="40%" height={20} />
          </Box>
        </Box>
        <Grid container spacing={2}>
          {[1, 2, 3, 4].map((j) => (
            <Grid item xs={12} sm={6} md={4} lg={3} key={j}>
              <Skeleton variant="rounded" height={200} sx={{ borderRadius: 3 }} />
            </Grid>
          ))}
        </Grid>
      </Paper>
    ))}
  </Box>
);

export default MaterialsSkeleton;
