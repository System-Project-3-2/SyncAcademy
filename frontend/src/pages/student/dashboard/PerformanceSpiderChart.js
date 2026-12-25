// SPDX-License-Identifier: MIT
import React from 'react';
import { Box, Typography, useTheme, alpha } from '@mui/material';

export const MAX_SPIDER_COURSES = 8;

const toShortCourseLabel = (courseNo, courseTitle) => {
  if (courseNo) return String(courseNo).toUpperCase();
  if (!courseTitle) return 'COURSE';
  return courseTitle
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('') || 'COURSE';
};

export const PerformanceSpiderChart = ({ courses = [] }) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const chartSize = 500;
  const center = chartSize / 2;
  const maxRadius = 136;
  const rings = [20, 40, 60, 80, 100];
  const ASSIGNMENT_AREA_VISUAL_FLOOR = 3;
  const radialData = (courses.length ? courses : []).slice(0, MAX_SPIDER_COURSES);
  const assignmentStroke = isDark ? '#facc15' : '#d97706';
  const assignmentFill = alpha(assignmentStroke, isDark ? 0.24 : 0.3);
  const assignmentPointStroke = isDark ? '#fde68a' : '#fef3c7';
  const quizStroke = isDark ? '#ff4d4f' : '#dc2626';
  const quizFill = alpha(quizStroke, isDark ? 0.1 : 0.14);
  const quizPointStroke = isDark ? '#fda4af' : '#fecaca';
  const axisStroke = alpha(isDark ? '#d5e2ea' : '#1e293b', isDark ? 0.42 : 0.32);
  const ringStroke = alpha(isDark ? '#dde8ef' : '#334155', isDark ? 0.42 : 0.26);
  const outerRingStroke = alpha(isDark ? '#edf4f8' : '#0f172a', isDark ? 0.62 : 0.4);
  const labelColor = alpha(isDark ? '#f8fafc' : theme.palette.text.primary, isDark ? 0.96 : 0.9);
  const tickColor = alpha(isDark ? '#e4ecf2' : theme.palette.text.secondary, isDark ? 0.5 : 0.7);

  if (!radialData.length) {
    return (
      <Box
        sx={{
          minHeight: 320,
          display: 'grid',
          placeItems: 'center',
          textAlign: 'center',
          px: 3,
        }}
      >
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.8 }}>
            No performance data yet
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Complete quizzes and receive graded assignments to unlock your multi-course spider graph.
          </Typography>
        </Box>
      </Box>
    );
  }

  const axisCount = radialData.length;
  const angleStep = (Math.PI * 2) / axisCount;
  const startAngle = -Math.PI / 2;

  const getPoint = (index, percent, radiusOverride = null) => {
    const angle = startAngle + index * angleStep;
    const radius = radiusOverride !== null
      ? radiusOverride
      : (Math.max(0, Math.min(100, Number(percent) || 0)) / 100) * maxRadius;
    return {
      x: center + Math.cos(angle) * radius,
      y: center + Math.sin(angle) * radius,
      angle,
    };
  };

  const getAxisEnd = (index) => {
    const point = getPoint(index, 100, maxRadius);
    const labelPoint = getPoint(index, 100, maxRadius + 46);

    let anchor = 'middle';
    if (labelPoint.x < center - 16) anchor = 'end';
    if (labelPoint.x > center + 16) anchor = 'start';

    return {
      x: point.x,
      y: point.y,
      labelX: labelPoint.x,
      labelY: labelPoint.y,
      anchor,
    };
  };

  const toAssignmentAreaPercent = (value) => {
    const normalized = Math.max(0, Math.min(100, Number(value) || 0));
    if (normalized <= 0) return ASSIGNMENT_AREA_VISUAL_FLOOR;
    return normalized;
  };

  const assignmentPolygonPoints = radialData
    .map((course, index) => {
      const point = getPoint(index, toAssignmentAreaPercent(course.assignmentAverage));
      return `${point.x},${point.y}`;
    })
    .join(' ');

  const quizPolygonPoints = radialData
    .map((course, index) => {
      const point = getPoint(index, course.quizAverage);
      return `${point.x},${point.y}`;
    })
    .join(' ');

  const ringPolygons = rings.map((ring) => {
    const ringRadius = (ring / 100) * maxRadius;
    return radialData
      .map((_, index) => {
        const point = getPoint(index, ring, ringRadius);
        return `${point.x},${point.y}`;
      })
      .join(' ');
  });

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', flexDirection: 'column', alignItems: 'center', gap: 1.4 }}>
      <svg width="100%" viewBox={`0 0 ${chartSize} ${chartSize}`} style={{ maxWidth: 540 }}>
        <defs>
          <filter id="assignmentGlow">
            <feGaussianBlur stdDeviation="1.8" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="quizGlow">
            <feGaussianBlur stdDeviation="1.8" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {ringPolygons.map((points, index) => (
          <polygon
            key={`ring-${rings[index]}`}
            points={points}
            fill="none"
            stroke={index === ringPolygons.length - 1 ? outerRingStroke : ringStroke}
            strokeWidth={index === ringPolygons.length - 1 ? '2.2' : '1.5'}
          />
        ))}

        {radialData.map((_, index) => {
          const axis = getAxisEnd(index);
          return (
            <line
              key={`axis-${index}`}
              x1={center}
              y1={center}
              x2={axis.x}
              y2={axis.y}
              stroke={axisStroke}
              strokeWidth="1.4"
            />
          );
        })}

        <polygon
          points={quizPolygonPoints}
          fill={quizFill}
          stroke={quizStroke}
          strokeWidth="3.2"
          filter="url(#quizGlow)"
        />

        <polygon
          points={assignmentPolygonPoints}
          fill={assignmentFill}
          stroke={assignmentStroke}
          strokeWidth="3.8"
          filter="url(#assignmentGlow)"
        />

        {radialData.map((course, index) => {
          const assignmentPoint = getPoint(index, course.assignmentAverage);
          const quizPoint = getPoint(index, course.quizAverage);
          const axis = getAxisEnd(index);
          const shortLabel = toShortCourseLabel(course.courseNo, course.courseTitle);
          const overlap = Math.abs(Number(course.assignmentAverage || 0) - Number(course.quizAverage || 0)) < 0.2;

          return (
            <g key={`point-${course.courseId || index}`}>
              {overlap ? (
                <>
                  <circle cx={assignmentPoint.x} cy={assignmentPoint.y} r="7.4" fill={assignmentStroke} stroke={assignmentPointStroke} strokeWidth="1.4" />
                  <circle cx={quizPoint.x} cy={quizPoint.y} r="4.4" fill={quizStroke} stroke={quizPointStroke} strokeWidth="1.2" />
                </>
              ) : (
                <>
                  <circle cx={assignmentPoint.x} cy={assignmentPoint.y} r="6.4" fill={assignmentStroke} stroke={assignmentPointStroke} strokeWidth="1.6" />
                  <circle cx={quizPoint.x} cy={quizPoint.y} r="6" fill={quizStroke} stroke={quizPointStroke} strokeWidth="1.4" />
                </>
              )}
              <text
                x={axis.labelX}
                y={axis.labelY}
                fill={labelColor}
                textAnchor={axis.anchor}
                dominantBaseline="middle"
                style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.6px' }}
              >
                {shortLabel}
              </text>
            </g>
          );
        })}

        {rings.map((ring) => {
          const ringY = center - (ring / 100) * maxRadius;
          return (
            <text
              key={`ring-value-${ring}`}
              x={center + 6}
              y={ringY - 4}
              fill={tickColor}
              style={{ fontSize: '10px', fontWeight: 600 }}
            >
              {ring}
            </text>
          );
        })}
      </svg>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.2, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: assignmentStroke, boxShadow: `0 0 8px ${alpha(assignmentStroke, 0.72)}` }} />
          <Typography variant="body2" sx={{ color: labelColor, fontWeight: 700 }}>
            Assignment
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: quizStroke, boxShadow: `0 0 8px ${alpha(quizStroke, 0.72)}` }} />
          <Typography variant="body2" sx={{ color: labelColor, fontWeight: 700 }}>
            Quiz
          </Typography>
        </Box>
      </Box>
    </Box>
  );
};
