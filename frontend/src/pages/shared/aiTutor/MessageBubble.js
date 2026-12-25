// SPDX-License-Identifier: MIT
import React, { useState } from 'react';
import { Box, Typography, IconButton, Paper, Avatar, Chip, Tooltip, alpha } from '@mui/material';
import {
  SmartToy as BotIcon,
  Person as UserIcon,
  FolderOpen as SourceIcon,
  ContentCopy as CopyIcon,
  Check as CheckIcon,
} from '@mui/icons-material';
import MarkdownText from './MarkdownText';

// ── Message Bubble ───────────────────────────────────────
const MessageBubble = ({ message, theme }) => {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);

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
            <SourceIcon sx={{ fontSize: 16, color: 'text.secondary', mt: 0.25 }} />
            {message.sources.map((src, i) => {
              const materialUrl = src?.fileUrl;
              const isLink = isValidExternalUrl(materialUrl);
              const sourceLabel = [src?.courseNo, src?.courseTitle].filter(Boolean).join(' - ') || 'Source material';
              return (
                <Tooltip
                  key={i}
                  title={isLink ? 'Open source material' : 'Source link unavailable'}
                >
                  <span>
                    <Chip
                      component={isLink ? 'a' : 'div'}
                      href={isLink ? materialUrl : undefined}
                      target={isLink ? '_blank' : undefined}
                      rel={isLink ? 'noopener noreferrer' : undefined}
                      clickable={isLink}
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
