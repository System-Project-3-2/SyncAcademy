// SPDX-License-Identifier: MIT
import React from 'react';
import { Box, Typography, IconButton, Tooltip } from '@mui/material';
import {
  ThumbUp as ThumbUpIcon,
  ThumbDown as ThumbDownIcon,
  ThumbUpOutlined as ThumbUpOutlinedIcon,
  ThumbDownOutlined as ThumbDownOutlinedIcon,
} from '@mui/icons-material';

// ─── Vote Controls ───────────────────────────────────────────────────────────

const VoteControls = ({ votes = [], currentUserId, onVote, size = 'small' }) => {
  const score = votes.reduce((sum, v) => sum + v.value, 0);
  const myVote = votes.find((v) => v.user === currentUserId || v.user?._id === currentUserId);
  const myValue = myVote?.value || 0;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
      <Tooltip title="Upvote">
        <IconButton
          size={size}
          onClick={(e) => { e.stopPropagation(); onVote(myValue === 1 ? 0 : 1); }}
          sx={{ p: 0.25, color: myValue === 1 ? 'success.main' : 'text.disabled', '&:hover': { color: 'success.main' } }}
        >
          {myValue === 1 ? <ThumbUpIcon sx={{ fontSize: size === 'small' ? 16 : 20 }} /> : <ThumbUpOutlinedIcon sx={{ fontSize: size === 'small' ? 16 : 20 }} />}
        </IconButton>
      </Tooltip>
      <Typography
        variant="caption"
        fontWeight={700}
        sx={{ minWidth: 20, textAlign: 'center', color: score > 0 ? 'success.main' : score < 0 ? 'error.main' : 'text.disabled' }}
      >
        {score}
      </Typography>
      <Tooltip title="Downvote">
        <IconButton
          size={size}
          onClick={(e) => { e.stopPropagation(); onVote(myValue === -1 ? 0 : -1); }}
          sx={{ p: 0.25, color: myValue === -1 ? 'error.main' : 'text.disabled', '&:hover': { color: 'error.main' } }}
        >
          {myValue === -1 ? <ThumbDownIcon sx={{ fontSize: size === 'small' ? 16 : 20 }} /> : <ThumbDownOutlinedIcon sx={{ fontSize: size === 'small' ? 16 : 20 }} />}
        </IconButton>
      </Tooltip>
    </Box>
  );
};

export default VoteControls;
