// SPDX-License-Identifier: MIT
import React from 'react';
import { Chip } from '@mui/material';
import { Star as StarIcon } from '@mui/icons-material';

// ─── Contribution Badge (shown next to username) ─────────────────────────────

const ContributionBadge = ({ contribution }) => {
  if (!contribution && contribution !== 0) return null;
  return (
    <Chip
      icon={<StarIcon sx={{ fontSize: '11px !important' }} />}
      label={contribution}
      size="small"
      color={contribution > 0 ? 'success' : contribution < 0 ? 'error' : 'default'}
      variant="outlined"
      sx={{ height: 18, fontSize: '0.6rem', fontWeight: 700, ml: 0.5 }}
    />
  );
};

export default ContributionBadge;
