// SPDX-License-Identifier: MIT
import React from 'react';
import { Button, Stack, Typography } from '@mui/material';
import { Undo as RestoreIcon } from '@mui/icons-material';

/** Materials the student dismissed, each with a button to recommend it again. */
const DismissedMaterials = ({ materials = [], onRestore }) => {
  if (!materials.length) return null;
  return (
    <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
      <Typography variant="caption" color="text.secondary">
        Dismissed:
      </Typography>
      {materials.map((material) => (
        <Button
          key={material.materialId}
          size="small"
          color="inherit"
          startIcon={<RestoreIcon fontSize="small" />}
          aria-label={`Recommend ${material.title} again`}
          onClick={() => onRestore(material)}
          sx={{ textTransform: 'none' }}
        >
          {material.title}
        </Button>
      ))}
    </Stack>
  );
};

export default DismissedMaterials;
