// SPDX-License-Identifier: MIT
import React from 'react';
import { Typography } from '@mui/material';

// ─── Linkify text (make URLs clickable in content) ───────────────────────────

const URL_REGEX = /(https?:\/\/[^\s<]+)/g;
const URL_TEST = /^https?:\/\/[^\s<]+$/;

const LinkifiedText = ({ text, variant = 'body2', color, sx = {} }) => {
  if (!text) return null;
  const parts = text.split(URL_REGEX);
  return (
    <Typography variant={variant} color={color} sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', ...sx }}>
      {parts.map((part, i) =>
        URL_TEST.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>
            {part}
          </a>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
    </Typography>
  );
};

export default LinkifiedText;
