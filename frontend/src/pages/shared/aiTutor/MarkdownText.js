// SPDX-License-Identifier: MIT
import React from 'react';
import { Box, Typography, Paper } from '@mui/material';

// ── Markdown-lite renderer ───────────────────────────────
// Renders basic markdown: **bold**, `code`, ```blocks```, bullet points
const MarkdownText = ({ text }) => {
  if (!text) return null;

  const lines = text.split('\n');
  const elements = [];
  let inCodeBlock = false;
  let codeLines = [];
  let codeKey = 0;

  const processInline = (line, key) => {
    // Bold
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <span key={key}>
        {parts.map((part, i) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={i}>{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return (
              <code
                key={i}
                style={{
                  background: 'rgba(0,0,0,0.08)',
                  borderRadius: 4,
                  padding: '2px 6px',
                  fontSize: '0.9em',
                  fontFamily: 'monospace',
                }}
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return part;
        })}
      </span>
    );
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith('```')) {
      if (inCodeBlock) {
        elements.push(
          <Paper
            key={`code-${codeKey++}`}
            sx={{
              p: 1.5,
              my: 1,
              bgcolor: 'grey.900',
              color: 'grey.100',
              borderRadius: 2,
              fontFamily: 'monospace',
              fontSize: '0.85em',
              whiteSpace: 'pre-wrap',
              overflowX: 'auto',
            }}
          >
            {codeLines.join('\n')}
          </Paper>
        );
        codeLines = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    // Bullet points
    if (line.match(/^[\s]*[-•*]\s/)) {
      elements.push(
        <Box key={i} sx={{ display: 'flex', gap: 1, ml: 1, my: 0.25 }}>
          <Typography variant="body2" sx={{ minWidth: 12 }}>•</Typography>
          <Typography variant="body2" sx={{ lineHeight: 1.6 }}>
            {processInline(line.replace(/^[\s]*[-•*]\s/, ''), i)}
          </Typography>
        </Box>
      );
      continue;
    }

    // Numbered list
    if (line.match(/^[\s]*\d+[.)]\s/)) {
      const match = line.match(/^[\s]*(\d+[.)])\s(.*)/);
      elements.push(
        <Box key={i} sx={{ display: 'flex', gap: 1, ml: 1, my: 0.25 }}>
          <Typography variant="body2" sx={{ minWidth: 20, fontWeight: 600 }}>{match[1]}</Typography>
          <Typography variant="body2" sx={{ lineHeight: 1.6 }}>
            {processInline(match[2], i)}
          </Typography>
        </Box>
      );
      continue;
    }

    // Headings
    if (line.startsWith('### ')) {
      elements.push(
        <Typography key={i} variant="subtitle2" fontWeight={700} sx={{ mt: 1.5, mb: 0.5 }}>
          {line.slice(4)}
        </Typography>
      );
      continue;
    }
    if (line.startsWith('## ')) {
      elements.push(
        <Typography key={i} variant="subtitle1" fontWeight={700} sx={{ mt: 1.5, mb: 0.5 }}>
          {line.slice(3)}
        </Typography>
      );
      continue;
    }

    // Empty line
    if (line.trim() === '') {
      elements.push(<Box key={i} sx={{ height: 8 }} />);
      continue;
    }

    // Regular text
    elements.push(
      <Typography key={i} variant="body2" sx={{ lineHeight: 1.7 }}>
        {processInline(line, i)}
      </Typography>
    );
  }

  return <>{elements}</>;
};

export default MarkdownText;
