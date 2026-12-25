// SPDX-License-Identifier: MIT
import React from 'react';
import {
  Box,
  Typography,
  Grid,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Badge,
  alpha,
  useTheme,
} from '@mui/material';
import {
  ExpandMore as ExpandMoreIcon,
  Folder as FolderIcon,
  FolderOpen as FolderOpenIcon,
} from '@mui/icons-material';
import MaterialCardItem from './MaterialCardItem';

// Course Group Accordion Component
const CourseGroup = ({ courseNo, courseTitle, materials, expandedCourse, onExpand, userRole, currentUserId, onDelete, onEdit, onDownload, onView, onViewTags }) => {
  const theme = useTheme();
  const isExpanded = expandedCourse === courseNo;

  return (
    <Accordion
      expanded={isExpanded}
      onChange={() => onExpand(isExpanded ? null : courseNo)}
      elevation={0}
      sx={{
        border: '1px solid',
        borderColor: isExpanded ? 'primary.main' : 'divider',
        borderRadius: '16px !important',
        mb: 2,
        overflow: 'hidden',
        transition: 'all 0.3s ease',
        '&:before': { display: 'none' },
        '&:hover': {
          borderColor: 'primary.main',
        },
      }}
    >
      <AccordionSummary
        expandIcon={
          <ExpandMoreIcon
            sx={{
              color: isExpanded ? 'primary.main' : 'text.secondary',
              transition: 'transform 0.3s',
            }}
          />
        }
        sx={{
          bgcolor: isExpanded ? alpha(theme.palette.primary.main, 0.04) : 'transparent',
          minHeight: 72,
          '& .MuiAccordionSummary-content': {
            my: 1.5,
          },
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, width: '100%' }}>
          <Box
            sx={{
              p: 1.5,
              borderRadius: 2,
              bgcolor: isExpanded
                ? alpha(theme.palette.primary.main, 0.12)
                : theme.palette.mode === 'dark'
                ? alpha(theme.palette.background.paper, 0.5)
                : alpha(theme.palette.grey[200], 0.6),
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.3s',
            }}
          >
            {isExpanded ? (
              <FolderOpenIcon sx={{ fontSize: 28, color: 'primary.main' }} />
            ) : (
              <FolderIcon sx={{ fontSize: 28, color: 'text.secondary' }} />
            )}
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography
              variant="h6"
              fontWeight={600}
              sx={{
                color: isExpanded ? 'primary.main' : 'text.primary',
                transition: 'color 0.3s',
              }}
            >
              {courseTitle}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {courseNo} • {materials.length} material{materials.length !== 1 ? 's' : ''}
            </Typography>
          </Box>
          <Badge
            badgeContent={materials.length}
            color="primary"
            sx={{
              mr: 2,
              '& .MuiBadge-badge': {
                fontSize: '0.85rem',
                height: 24,
                minWidth: 24,
                borderRadius: 12,
              },
            }}
          />
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ 
        p: 3, 
        bgcolor: theme.palette.mode === 'dark' 
          ? alpha(theme.palette.background.paper, 0.6)
          : alpha(theme.palette.grey[50], 0.5)
      }}>
        <Grid container spacing={2}>
          {materials.map((material) => (
            <Grid item xs={12} sm={6} md={4} lg={3} key={material._id}>
              <MaterialCardItem
                material={material}
                userRole={userRole}
                currentUserId={currentUserId}
                onDelete={onDelete}
                onEdit={onEdit}
                onDownload={onDownload}
                onView={onView}
                onViewTags={onViewTags}
              />
            </Grid>
          ))}
        </Grid>
      </AccordionDetails>
    </Accordion>
  );
};

export default CourseGroup;
