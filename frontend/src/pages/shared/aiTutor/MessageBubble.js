// SPDX-License-Identifier: MIT
import React, { useState } from 'react';
import { Box, Typography, IconButton, Paper, Avatar, Chip, Tooltip, alpha } from '@mui/material';
import {
  SmartToy as BotIcon,
  Person as UserIcon,
  FolderOpen as SourceIcon,
  Language as WebIcon,
  ContentCopy as CopyIcon,
  Check as CheckIcon,
} from '@mui/icons-material';
import MarkdownText from './MarkdownText';

// Where the answer came from; keys match the routes sent by the backend
const ORIGIN_LABELS = {
  materials: { label: 'From your materials', color: 'success' },
  general: { label: 'General knowledge', color: 'default' },
  web: { label: 'Web search', color: 'info' },
};

/** "p. 3", "pp. 3-4", "slide 7", or "" when the place in the material is unknown */
const describeLocation = ({ page, pageEnd, pageType }) => {
  if (!page || !pageType) return '';
  const isRange = pageEnd > page;
  const unit = pageType === 'slide' ? (isRange ? 'slides' : 'slide') : isRange ? 'pp.' : 'p.';
  return `${unit} ${isRange ? `${page}-${pageEnd}` : page}`;
};

/** Browsers open a PDF at the page named after the # */
const withPage = (url, { page, pageType }) => (page && pageType === 'page' ? `${url}#page=${page}` : url);

// ── Message Bubble ───────────────────────────────────────
const MessageBubble = ({ message, theme }) => {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);
  const origins = (message.ragMetadata?.route || '')
    .split('+')
    .map((key) => ORIGIN_LABELS[key])
    .filter(Boolean);

  const isValidExternalUrl = (value) => {
    if (typeof value !== 'string' || !value.trim()) return false;
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Box
      sx={{
        display: 'flex',
        gap: 1.5,
        mb: 2,
        flexDirection: isUser ? 'row-reverse' : 'row',
        alignItems: 'flex-start',
      }}
    >
      <Avatar
        sx={{
          width: 36,
          height: 36,
          bgcolor: isUser ? 'primary.main' : alpha(theme.palette.success.main, 0.15),
          color: isUser ? 'white' : 'success.main',
          mt: 0.5,
        }}
      >
        {isUser ? <UserIcon fontSize="small" /> : <BotIcon fontSize="small" />}
      </Avatar>

      <Box sx={{ maxWidth: '75%', minWidth: 0 }}>
        {/* Answer origin */}
        {!isUser && origins.length > 0 && (
          <Box sx={{ display: 'flex', gap: 0.5, mb: 0.75, flexWrap: 'wrap' }}>
            {origins.map(({ label, color }) => (
              <Chip
                key={label}
                label={label}
                color={color}
                size="small"
                variant="outlined"
                sx={{ fontSize: '0.7rem', height: 22 }}
              />
            ))}
          </Box>
        )}

        <Paper
          elevation={0}
          sx={{
            p: 2,
            borderRadius: 3,
            bgcolor: isUser
              ? 'primary.main'
              : alpha(theme.palette.background.paper, 0.8),
            color: isUser ? 'white' : 'text.primary',
            border: isUser ? 'none' : `1px solid ${theme.palette.divider}`,
            position: 'relative',
          }}
        >
          {isUser ? (
            <Typography variant="body2" sx={{ lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
              {message.content}
            </Typography>
          ) : (
            <MarkdownText text={message.content} />
          )}

          {/* Copy button for assistant messages */}
          {!isUser && (
            <Tooltip title={copied ? 'Copied!' : 'Copy'}>
              <IconButton
                size="small"
                onClick={handleCopy}
                sx={{
                  position: 'absolute',
                  top: 4,
                  right: 4,
                  opacity: 0.4,
                  '&:hover': { opacity: 1 },
                }}
              >
                {copied ? <CheckIcon sx={{ fontSize: 16 }} /> : <CopyIcon sx={{ fontSize: 16 }} />}
              </IconButton>
            </Tooltip>
          )}
        </Paper>

        {/* Sources */}
        {!isUser && message.sources && message.sources.length > 0 && (
          <Box sx={{ display: 'flex', gap: 0.5, mt: 0.75, flexWrap: 'wrap' }}>
            {message.sources.map((src, i) => {
              const isWeb = src?.kind === 'web';
              const sourceUrl = isWeb ? src.url : src?.fileUrl;
              const isLink = isValidExternalUrl(sourceUrl);
              const sourceName = isWeb
                ? src.title
                : [src?.courseNo, src?.title || src?.courseTitle].filter(Boolean).join(' - ');
              const location = isWeb ? '' : describeLocation(src || {});
              const sourceLabel = `[${i + 1}] ${sourceName || 'Source material'}${location && `, ${location}`}`;
              return (
                <Tooltip
                  key={i}
                  title={isLink ? (isWeb ? sourceUrl : 'Open source material') : 'Source link unavailable'}
                >
                  <span>
                    <Chip
                      component={isLink ? 'a' : 'div'}
                      href={isLink ? (isWeb ? sourceUrl : withPage(sourceUrl, src)) : undefined}
                      target={isLink ? '_blank' : undefined}
                      rel={isLink ? 'noopener noreferrer' : undefined}
                      clickable={isLink}
                      icon={isWeb ? <WebIcon /> : <SourceIcon />}
                      label={sourceLabel}
                      size="small"
                      variant="outlined"
                      sx={{
                        fontSize: '0.7rem',
                        height: 22,
                        textDecoration: 'none',
                        '&:hover': isLink
                          ? {
                              borderColor: theme.palette.primary.main,
                              color: 'primary.main',
                            }
                          : undefined,
                      }}
                    />
                  </span>
                </Tooltip>
              );
            })}
          </Box>
        )}

        <Typography
          variant="caption"
          color="text.disabled"
          sx={{ mt: 0.5, display: 'block', textAlign: isUser ? 'right' : 'left' }}
        >
          {message.timestamp
            ? new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : ''}
        </Typography>
      </Box>
    </Box>
  );
};

export default MessageBubble;
