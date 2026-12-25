// SPDX-License-Identifier: MIT
import React from 'react';
import { Box, Typography, Avatar, Chip, alpha } from '@mui/material';
import { School as TutorIcon } from '@mui/icons-material';

// ── Welcome Screen ───────────────────────────────────────
const WelcomeScreen = ({ theme, onSuggestion }) => {
  const suggestions = [
    "What topics are covered in the uploaded materials?",
    "How does the SyncAcademy platform work?",
    "Explain the key concepts from the latest notes",
    "Help me understand semantic search",
  ];

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        flex: 1,
        p: 4,
        textAlign: 'center',
      }}
    >
      <Avatar
        sx={{
          width: 72,
          height: 72,
          bgcolor: alpha(theme.palette.primary.main, 0.1),
          color: 'primary.main',
          mb: 2,
        }}
      >
        <TutorIcon sx={{ fontSize: 40 }} />
      </Avatar>
      <Typography variant="h5" fontWeight={700} gutterBottom>
        SyncAcademy Tutor
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 4, maxWidth: 500 }}>
        I'm your AI-powered learning assistant. Ask me anything about your course
        materials, or let me help you understand how this platform works!
      </Typography>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, justifyContent: 'center', maxWidth: 600 }}>
        {suggestions.map((s, i) => (
          <Chip
            key={i}
            label={s}
            variant="outlined"
            clickable
            onClick={() => onSuggestion(s)}
            sx={{
              borderRadius: 3,
              py: 2.5,
              px: 0.5,
              fontSize: '0.85rem',
              borderColor: alpha(theme.palette.primary.main, 0.3),
              '&:hover': {
                bgcolor: alpha(theme.palette.primary.main, 0.08),
                borderColor: 'primary.main',
              },
            }}
          />
        ))}
      </Box>
    </Box>
  );
};

export default WelcomeScreen;
