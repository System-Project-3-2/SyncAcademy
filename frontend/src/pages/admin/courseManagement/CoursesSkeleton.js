// SPDX-License-Identifier: MIT
import React from 'react';
import { Grid, Skeleton } from '@mui/material';

// Loading Skeleton
const CoursesSkeleton = () => (
  <Grid container spacing={2}>
    {[1, 2, 3, 4, 5, 6].map((i) => (
      <Grid item xs={12} sm={6} md={4} key={i}>
        <Skeleton variant="rounded" height={220} sx={{ borderRadius: 3 }} />
      </Grid>
    ))}
  </Grid>
);

export default CoursesSkeleton;
