// SPDX-License-Identifier: MIT
import React from 'react';
import { Box, Typography, Card, CardContent, Chip, alpha, useTheme } from '@mui/material';
import {
  CheckCircle as SolvedIcon,
  Reply as ReplyIcon,
  QuestionMark as QuestionIcon,
} from '@mui/icons-material';
import { timeAgo } from './helpers';
import ContributionBadge from './ContributionBadge';

const DiscussionListCard = ({ discussion, onClick }) => {
  const theme = useTheme();
  const isSolved = discussion.status === 'solved';

  return (
    <Card
      elevation={0}
      onClick={onClick}
      sx={{
        cursor: 'pointer',
        border: '1px solid',
        borderColor: isSolved ? alpha(theme.palette.success.main, 0.4) : 'divider',
        borderRadius: 3,
        transition: 'all 0.2s',
        '&:hover': { borderColor: 'primary.main', boxShadow: `0 4px 14px ${alpha(theme.palette.primary.main, 0.1)}` },
        bgcolor: isSolved ? alpha(theme.palette.success.main, 0.02) : 'background.paper',
      }}
    >
      <CardContent sx={{ py: 1.5, px: 2 }}>
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', mt: 0.5, minWidth: 28 }}>
            {isSolved
              ? <SolvedIcon sx={{ color: 'success.main', fontSize: 22 }} />
              : <QuestionIcon sx={{ color: 'warning.main', fontSize: 22 }} />
            }
            {discussion.votes && (
              <Typography variant="caption" fontWeight={700} sx={{ color: (discussion.votes.reduce((s, v) => s + v.value, 0)) > 0 ? 'success.main' : (discussion.votes.reduce((s, v) => s + v.value, 0)) < 0 ? 'error.main' : 'text.disabled', mt: 0.25 }}>
                {discussion.votes.reduce((s, v) => s + v.value, 0)}
              </Typography>
            )}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.25 }}>
              <Typography variant="subtitle2" fontWeight={700} noWrap sx={{ maxWidth: 400 }}>{discussion.title}</Typography>
              <Chip
                label={isSolved ? 'Solved' : 'Open'}
                size="small"
                color={isSolved ? 'success' : 'warning'}
                sx={{ height: 18, fontSize: '0.6rem', fontWeight: 700 }}
              />
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden', mb: 0.5 }}>
              {discussion.content}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
              <Typography variant="caption" color="text.disabled">{discussion.author?.name}</Typography>
              <ContributionBadge contribution={discussion.author?.contribution} />
              <Typography variant="caption" color="text.disabled">·</Typography>
              <Typography variant="caption" color="text.disabled">{timeAgo(discussion.createdAt)}</Typography>
              <Chip
                icon={<ReplyIcon sx={{ fontSize: '11px !important' }} />}
                label={`${discussion.replyCount || 0} reply${discussion.replyCount !== 1 ? 's' : ''}`}
                size="small"
                variant="outlined"
                sx={{ height: 18, fontSize: '0.65rem' }}
              />
              {discussion.tags?.map((t, i) => (
                <Chip key={i} label={t} size="small" variant="outlined" sx={{ height: 16, fontSize: '0.6rem' }} />
              ))}
            </Box>
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
};

export default DiscussionListCard;
