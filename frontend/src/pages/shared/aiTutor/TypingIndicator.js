// SPDX-License-Identifier: MIT
import React from 'react';
import { Box, Typography, Paper, Avatar, alpha } from '@mui/material';
import { SmartToy as BotIcon } from '@mui/icons-material';

// ── Typing Indicator ─────────────────────────────────────
const TypingIndicator = ({ theme }) => (
  <Box sx={{ display: 'flex', gap: 1.5, mb: 2, alignItems: 'flex-start' }}>
    <Avatar
      sx={{
        width: 36,
        height: 36,
        bgcolor: alpha(theme.palette.success.main, 0.15),
        color: 'success.main',
      }}
    >
      <BotIcon fontSize="small" />
    </Avatar>
    <Paper
      elevation={0}
      sx={{
        p: 2,
        px: 3,
        borderRadius: 3,
        bgcolor: alpha(theme.palette.background.paper, 0.8),
        border: `1px solid ${theme.palette.divider}`,
        display: 'flex',
        gap: 0.75,
        alignItems: 'center',
      }}
    >
      {[0, 1, 2].map((i) => (
        <Box
          key={i}
          sx={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            bgcolor: 'text.disabled',
            animation: 'pulse 1.4s infinite ease-in-out',
            animationDelay: `${i * 0.2}s`,
            '@keyframes pulse': {
              '0%, 80%, 100%': { transform: 'scale(0.6)', opacity: 0.4 },
              '40%': { transform: 'scale(1)', opacity: 1 },
            },
          }}
        />
      ))}
      <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
        Thinking...
      </Typography>
    </Paper>
  </Box>
);

export default TypingIndicator;
