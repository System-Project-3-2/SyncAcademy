// SPDX-License-Identifier: MIT
import React from 'react';
import { Chip, Tooltip } from '@mui/material';

/** The topics of a question or material. Suggested ones can be told from chosen ones. */
const TopicChips = ({ tags = [] }) => {
  if (!tags.length) {
    return <Chip label="Needs a topic" size="small" color="warning" />;
  }
  return tags.map((tag) =>
    tag.source === 'auto' ? (
      <Tooltip key={tag.topicId} title="Suggested automatically">
        <Chip label={`${tag.topicId} (suggested)`} size="small" color="info" variant="outlined" />
      </Tooltip>
    ) : (
      <Chip key={tag.topicId} label={tag.topicId} size="small" variant="outlined" />
    )
  );
};

export default TopicChips;
