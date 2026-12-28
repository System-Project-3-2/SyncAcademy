// SPDX-License-Identifier: MIT
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import ktService from '../services/ktService';

const SHOWN = 3;

/**
 * A student's weak topics and recommendations in one course, and what they are based on.
 * The server remembers which materials were dismissed, so other ones take their place.
 */
export const useAdaptiveInsights = (courseId, weakLimit) => {
  const [insights, setInsights] = useState(null);
  const [explainability, setExplainability] = useState(null);
  const [loading, setLoading] = useState(false);
  const [explainabilityLoading, setExplainabilityLoading] = useState(false);
  const [error, setError] = useState('');
  const shownCourse = useRef(''); // answers for a course that was left are ignored

  const loadInsights = useCallback(async () => {
    const data = await ktService.getInsights(courseId, {
      weakLimit,
      topN: SHOWN,
      perTopic: 3,
      page: 1,
      limit: SHOWN,
    });
    if (shownCourse.current === courseId) setInsights(data);
  }, [courseId, weakLimit]);

  const loadExplainability = useCallback(async () => {
    const data = await ktService
      .getExplainability(courseId, { weakLimit: 5, topN: SHOWN, traceLimit: 12 })
      .catch(() => null);
    if (shownCourse.current === courseId) setExplainability(data);
  }, [courseId]);

  useEffect(() => {
    shownCourse.current = courseId;
    setInsights(null);
    setExplainability(null);
    setError('');
    setLoading(Boolean(courseId));
    setExplainabilityLoading(Boolean(courseId));
    if (!courseId) return;

    const isShown = () => shownCourse.current === courseId;
    loadInsights()
      .catch((err) => {
        if (isShown()) {
          setError(err?.response?.data?.message || 'Unable to load adaptive insights right now.');
        }
      })
      .finally(() => isShown() && setLoading(false));
    loadExplainability().finally(() => isShown() && setExplainabilityLoading(false));
  }, [courseId, loadInsights, loadExplainability]);

  const changeDismissed = async (material, recommendationAction) => {
    try {
      await ktService.logLearningEvent({
        courseId,
        topicId: material.topicId,
        eventType: 'material_view',
        materialId: material.materialId,
        materialType: material.type,
        materialTopicMatchScore: Number(material.score || 0),
        metadata: { recommendationAction, reasonCodes: material.reasonCodes || [] },
      });
      await Promise.all([loadInsights(), loadExplainability()]);
    } catch {
      toast.error('Your recommendations could not be updated. Please try again.');
    }
  };

  return {
    insights,
    explainability,
    loading,
    explainabilityLoading,
    error,
    dismiss: (material) => changeDismissed(material, 'dismiss'),
    restore: (material) => changeDismissed(material, 'restore'),
  };
};
