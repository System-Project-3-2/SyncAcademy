// SPDX-License-Identifier: MIT
/**
 * AI Tutor Chat Page
 * Answers from uploaded materials first, then general knowledge or web search
 */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Box,
  Typography,
  TextField,
  IconButton,
  Paper,
  Chip,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  ListItemIcon,
  Divider,
  Tooltip,
  CircularProgress,
  Alert,
  useTheme,
  alpha,
  useMediaQuery,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from '@mui/material';
import {
  Send as SendIcon,
  SmartToy as BotIcon,
  Add as NewChatIcon,
  Delete as DeleteIcon,
  DeleteSweep as ClearAllIcon,
  History as HistoryIcon,
  MenuOpen as SidebarIcon,
  Circle as StatusIcon,
} from '@mui/icons-material';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks';
import chatService from '../../services/chatService';
import enrollmentService from '../../services/enrollmentService';
import materialService from '../../services/materialService';
import ktService from '../../services/ktService';
import MessageBubble from './aiTutor/MessageBubble';
import TypingIndicator from './aiTutor/TypingIndicator';
import WelcomeScreen from './aiTutor/WelcomeScreen';
import AdaptiveTutorPanel from './aiTutor/AdaptiveTutorPanel';

// ── Main Chat Component ──────────────────────────────────
const AITutor = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const { user } = useAuth(); // ensure user is authenticated
  const navigate = useNavigate();
  const location = useLocation();

  // State
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(!isMobile);
  const [aiHealthy, setAiHealthy] = useState(null); // null=checking, true/false
  const [deleteDialog, setDeleteDialog] = useState({ open: false, id: null });
  const [error, setError] = useState(null);
  const [courses, setCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [insights, setInsights] = useState(null);
  const [explainability, setExplainability] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [explainabilityLoading, setExplainabilityLoading] = useState(false);
  const [insightsError, setInsightsError] = useState('');
  const [dismissedRecommendationIds, setDismissedRecommendationIds] = useState(new Set());
  const [helpfulRecommendationIds, setHelpfulRecommendationIds] = useState(new Set());

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const activeRequestRef = useRef(0);
  const healthFailureCountRef = useRef(0);
  const processedPrefillPromptRef = useRef('');
  const handleSendRef = useRef(null); // the latest handleSend, for the effect below

  // Auto-scroll to bottom
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, scrollToBottom]);

  useEffect(() => {
    const prefillPrompt = location.state?.prefillPrompt?.trim();
    if (!prefillPrompt || isLoading) return;

    if (processedPrefillPromptRef.current === prefillPrompt) {
      return;
    }
    processedPrefillPromptRef.current = prefillPrompt;

    handleSendRef.current(prefillPrompt);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state?.prefillPrompt, isLoading, navigate]);

  // Load sessions on mount
  useEffect(() => {
    chatService.warmUp();
    const loadSessions = async () => {
      try {
        const sessionsData = await chatService.getSessions();
        setSessions(sessionsData);
      } catch {
        // silently ignore – user just has no sessions yet
      }
    };
    loadSessions();
  }, []);

  // Load student courses for adaptive tutor panel
  useEffect(() => {
    const loadCourses = async () => {
      try {
        const enrolledCourses = await enrollmentService.getMyEnrolledCourses();
        const normalizedCourses = Array.isArray(enrolledCourses)
          ? enrolledCourses
          : enrolledCourses?.courses || [];

        setCourses(normalizedCourses);
        if (normalizedCourses.length > 0) {
          setSelectedCourseId((prev) => prev || normalizedCourses[0]._id);
        }
      } catch {
        setCourses([]);
      }
    };

    loadCourses();
  }, []);

  // Pull adaptive mastery/recommendation insights for selected course
  useEffect(() => {
    const loadInsights = async () => {
      if (!selectedCourseId) {
        setInsights(null);
        setInsightsError('');
        return;
      }

      setInsightsLoading(true);
      setInsightsError('');

      try {
        const data = await ktService.getInsights(selectedCourseId, {
          weakLimit: 5,
          topN: 3,
          perTopic: 3,
          page: 1,
          limit: 3,
        });
        setInsights(data);
      } catch (err) {
        setInsights(null);
        setInsightsError(err?.response?.data?.message || 'Unable to load adaptive insights right now.');
      } finally {
        setInsightsLoading(false);
      }
    };

    loadInsights();
  }, [selectedCourseId]);

  // Pull explainability payload for recommendation transparency.
  useEffect(() => {
    const loadExplainability = async () => {
      if (!selectedCourseId) {
        setExplainability(null);
        return;
      }

      setExplainabilityLoading(true);
      try {
        const data = await ktService.getExplainability(selectedCourseId, {
          weakLimit: 5,
          topN: 3,
          traceLimit: 12,
        });
        setExplainability(data);
      } catch {
        setExplainability(null);
      } finally {
        setExplainabilityLoading(false);
      }
    };

    loadExplainability();
  }, [selectedCourseId]);

  // Health check with retry every 15 seconds while offline
  useEffect(() => {
    let timer;
    const check = async () => {
      try {
        const health = await chatService.checkHealth();
        const healthy = health.healthy && health.modelLoaded;
        if (healthy) {
          healthFailureCountRef.current = 0;
          setAiHealthy(true);
        } else {
          healthFailureCountRef.current += 1;
          if (healthFailureCountRef.current >= 2) {
            setAiHealthy(false);
          }
        }
      } catch {
        healthFailureCountRef.current += 1;
        if (healthFailureCountRef.current >= 2) {
          setAiHealthy(false);
        }
      }
    };
    check();
    timer = setInterval(check, 15000);
    return () => clearInterval(timer);
  }, []);

  // Load a specific session
  const loadSession = async (id) => {
    stopShowingCurrentAnswer();
    try {
      const session = await chatService.getSession(id);
      setSessionId(session._id);
      setMessages(session.messages);
      setError(null);
      if (isMobile) setSidebarOpen(false);
    } catch {
      setError('Failed to load chat session');
    }
  };

  // Start new chat
  const newChat = () => {
    stopShowingCurrentAnswer();
    setSessionId(null);
    setMessages([]);
    setError(null);
    if (isMobile) setSidebarOpen(false);
    inputRef.current?.focus();
  };

  // An answer still being written belongs to the chat it was asked in. After
  // switching chats it finishes in the background and is saved to that chat.
  const stopShowingCurrentAnswer = () => {
    activeRequestRef.current += 1;
    setIsLoading(false);
  };

  // Send message
  const handleSend = async (overrideMessage) => {
    const text = overrideMessage || input.trim();
    if (!text || isLoading) return;

    const requestId = activeRequestRef.current + 1;
    activeRequestRef.current = requestId;
    const isActive = () => activeRequestRef.current === requestId;

    setInput('');
    setError(null);
    setIsLoading(true);

    // Show the user's message now; the answer is added once its text starts arriving
    const userMsg = { role: 'user', content: text, timestamp: new Date().toISOString() };
    const previousMessages = messages;
    const answer = { role: 'assistant', content: '', ragMetadata: {}, isStreaming: true };
    setMessages([...previousMessages, userMsg]);

    const handleEvent = (event) => {
      if (event.type === 'route') answer.ragMetadata = { route: event.route };
      if (event.type === 'token') answer.content += event.text;
      if (event.type === 'reset') answer.content = '';
      if (isActive()) {
        setMessages([...previousMessages, userMsg, ...(answer.content ? [{ ...answer }] : [])]);
      }
    };

    try {
      const response = await chatService.streamMessage(text, sessionId, handleEvent);
      if (isActive()) {
        setSessionId(response.sessionId);
        setMessages([...previousMessages, userMsg, response.message]);
      }

      // Refresh sessions list
      const updated = await chatService.getSessions();
      setSessions(updated);
    } catch (err) {
      if (isActive()) {
        setError(err.response?.data?.message || err.message || 'Failed to get a response. Is the AI model running?');
        // Remove the unanswered message and give the text back for another try
        setMessages(previousMessages);
        setInput(text);
      }
    } finally {
      if (isActive()) setIsLoading(false);
    }
  };

  handleSendRef.current = handleSend;

  // Delete session
  const handleDeleteSession = async () => {
    const { id } = deleteDialog;
    if (!id) return;
    try {
      await chatService.deleteSession(id);
      setSessions((prev) => prev.filter((s) => s._id !== id));
      if (sessionId === id) newChat();
    } catch {
      setError('Failed to delete session');
    }
    setDeleteDialog({ open: false, id: null });
  };

  // Clear all sessions
  const handleClearAll = async () => {
    try {
      await chatService.clearSessions();
      setSessions([]);
      newChat();
    } catch {
      setError('Failed to clear sessions');
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleOpenMaterial = async (recommendation) => {
    const materialId = recommendation?.materialId;
    if (!materialId) return;

    if (selectedCourseId && recommendation?.topicId) {
      ktService.logLearningEvent({
        courseId: selectedCourseId,
        topicId: recommendation.topicId,
        sourceType: 'material',
        eventType: 'material_view',
        materialId,
        materialType: recommendation.type,
        materialTopicMatchScore: Number(recommendation.score || 0),
        metadata: { recommendationAction: 'open', reasonCodes: recommendation.reasonCodes || [] },
      }).catch(() => {});
    }

    try {
      const response = await materialService.getSignedUrl(materialId);
      const signedUrl = response?.url;
      if (signedUrl) {
        const link = document.createElement('a');
        link.href = signedUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        navigate(`/${user?.role || 'student'}/materials`);
      }
    } catch {
      navigate(`/${user?.role || 'student'}/materials`);
    }
  };

  const handleMarkHelpful = (recommendation) => {
    const materialId = String(recommendation?.materialId || '');
    if (!materialId) return;
    setHelpfulRecommendationIds((prev) => new Set(prev).add(materialId));

    if (selectedCourseId && recommendation?.topicId) {
      ktService.logLearningEvent({
        courseId: selectedCourseId,
        topicId: recommendation.topicId,
        sourceType: 'material',
        eventType: 'material_view',
        materialId,
        materialType: recommendation.type,
        materialTopicMatchScore: Number(recommendation.score || 0),
        metadata: { recommendationAction: 'helpful', reasonCodes: recommendation.reasonCodes || [] },
      }).catch(() => {});
    }
  };

  const handleDismissRecommendation = (recommendation) => {
    const materialId = String(recommendation?.materialId || '');
    if (!materialId) return;
    setDismissedRecommendationIds((prev) => new Set(prev).add(materialId));

    if (selectedCourseId && recommendation?.topicId) {
      ktService.logLearningEvent({
        courseId: selectedCourseId,
        topicId: recommendation.topicId,
        sourceType: 'material',
        eventType: 'material_view',
        materialId,
        materialType: recommendation.type,
        materialTopicMatchScore: Number(recommendation.score || 0),
        metadata: { recommendationAction: 'dismiss', reasonCodes: recommendation.reasonCodes || [] },
      }).catch(() => {});
    }
  };

  const handleQuickCheck = (recommendation) => {
    const topicText = recommendation?.topicId || 'this topic';
    const materialText = recommendation?.title || 'the suggested material';
    const prompt = `Give me a quick 3-question check on ${topicText} based on ${materialText}. Keep it concise and include answers at the end.`;

    if (selectedCourseId && recommendation?.topicId) {
      ktService.logLearningEvent({
        courseId: selectedCourseId,
        topicId: recommendation.topicId,
        sourceType: 'hint',
        eventType: 'hint_used',
        metadata: { recommendationAction: 'quick_check_requested' },
      }).catch(() => {});
    }

    handleSend(prompt);
  };

  // ── Sidebar Drawer ──────────────────
  const sidebarWidth = 280;
  const sidebar = (
    <Box
      sx={{
        width: sidebarWidth,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'background.paper',
        borderRight: `1px solid ${theme.palette.divider}`,
      }}
    >
      <Box sx={{ p: 2 }}>
        <Button
          fullWidth
          variant="outlined"
          startIcon={<NewChatIcon />}
          onClick={newChat}
          sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 600 }}
        >
          New Chat
        </Button>
      </Box>
      <Divider />

      <Box sx={{ flex: 1, overflow: 'auto' }}>
        <Box sx={{ p: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="caption" color="text.secondary" fontWeight={600}>
            HISTORY
          </Typography>
          {sessions.length > 0 && (
            <Tooltip title="Clear all">
              <IconButton size="small" onClick={handleClearAll}>
                <ClearAllIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
        <List dense>
          {sessions.map((s) => (
            <ListItem
              key={s._id}
              disablePadding
              secondaryAction={
                <IconButton
                  edge="end"
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteDialog({ open: true, id: s._id });
                  }}
                  sx={{ opacity: 0.4, '&:hover': { opacity: 1 } }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              }
            >
              <ListItemButton
                selected={sessionId === s._id}
                onClick={() => loadSession(s._id)}
                sx={{ borderRadius: 1.5, mx: 0.5 }}
              >
                <ListItemIcon sx={{ minWidth: 32 }}>
                  <HistoryIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText
                  primary={s.title}
                  primaryTypographyProps={{
                    noWrap: true,
                    variant: 'body2',
                    fontWeight: sessionId === s._id ? 600 : 400,
                  }}
                />
              </ListItemButton>
            </ListItem>
          ))}
          {sessions.length === 0 && (
            <Typography variant="caption" color="text.disabled" sx={{ p: 2, display: 'block', textAlign: 'center' }}>
              No chat history yet
            </Typography>
          )}
        </List>
      </Box>

      {/* Health status */}
      <Divider />
      <Box sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
        <StatusIcon
          sx={{
            fontSize: 10,
            color: aiHealthy === null ? 'warning.main' : aiHealthy ? 'success.main' : 'error.main',
          }}
        />
        <Typography variant="caption" color="text.secondary">
          {aiHealthy === null ? 'Checking AI...' : aiHealthy ? 'AI Model Online' : 'AI Model Offline'}
        </Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', height: { xs: 'calc(100vh - 88px)', sm: 'calc(100vh - 104px)', md: 'calc(100vh - 112px)' }, overflow: 'hidden' }}>
      {/* Sidebar */}
      {isMobile ? (
        <Drawer open={sidebarOpen} onClose={() => setSidebarOpen(false)}>
          {sidebar}
        </Drawer>
      ) : (
        sidebarOpen && sidebar
      )}

      {/* Main Chat Area */}
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          bgcolor: alpha(theme.palette.background.default, 0.5),
        }}
      >
        {/* Header */}
        <Paper
          elevation={0}
          sx={{
            p: 1.5,
            px: 2,
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 1,
            borderBottom: `1px solid ${theme.palette.divider}`,
            borderRadius: 0,
          }}
        >
          <Tooltip title="Toggle history">
            <IconButton size="small" onClick={() => setSidebarOpen((v) => !v)}>
              <SidebarIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <BotIcon color="primary" />
          <Typography variant="subtitle1" fontWeight={600}>
            AI Tutor
          </Typography>
          <Chip
            label="RAG-Powered"
            size="small"
            color="success"
            variant="outlined"
            sx={{ ml: 'auto', fontSize: '0.7rem', height: 24, display: { xs: 'none', sm: 'inline-flex' } }}
          />
        </Paper>

        {/* Messages Area */}
        <Box sx={{ flex: 1, overflow: 'auto', p: { xs: 1, sm: 2 } }}>
          <AdaptiveTutorPanel
            theme={theme}
            courses={courses}
            selectedCourseId={selectedCourseId}
            onCourseChange={setSelectedCourseId}
            insights={insights}
            explainability={explainability}
            loading={insightsLoading}
            explainabilityLoading={explainabilityLoading}
            error={insightsError}
            dismissedIds={dismissedRecommendationIds}
            helpfulIds={helpfulRecommendationIds}
            onOpenMaterial={handleOpenMaterial}
            onMarkHelpful={handleMarkHelpful}
            onDismiss={handleDismissRecommendation}
            onQuickCheck={handleQuickCheck}
          />

          {aiHealthy === false && (
            <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>
              AI model is offline. Make sure Ollama is running locally (<code>ollama serve</code>). Retrying automatically...
            </Alert>
          )}
          {error && (
            <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: 2 }}>
              {error}
            </Alert>
          )}

          {messages.length === 0 && !isLoading ? (
            <WelcomeScreen theme={theme} onSuggestion={handleSend} />
          ) : (
            <>
              {messages.map((msg, i) => (
                <MessageBubble key={i} message={msg} theme={theme} />
              ))}
              {isLoading && !messages[messages.length - 1]?.isStreaming && <TypingIndicator theme={theme} />}
              <div ref={messagesEndRef} />
            </>
          )}
        </Box>

        {/* Input Area */}
        <Paper
          elevation={0}
          sx={{
            p: { xs: 1.25, sm: 2 },
            borderTop: `1px solid ${theme.palette.divider}`,
            borderRadius: 0,
          }}
        >
          <Box
            sx={{
              display: 'flex',
              gap: 1,
              alignItems: { xs: 'stretch', sm: 'flex-end' },
              flexDirection: { xs: 'column', sm: 'row' },
              maxWidth: 900,
              mx: 'auto',
            }}
          >
            <TextField
              inputRef={inputRef}
              fullWidth
              multiline
              maxRows={4}
              placeholder="Ask me anything..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              variant="outlined"
              size="small"
              sx={{
                '& .MuiOutlinedInput-root': {
                  borderRadius: 3,
                  bgcolor: 'background.paper',
                },
              }}
            />
            <IconButton
              color="primary"
              onClick={() => handleSend()}
              aria-label="Send message"
              disabled={!input.trim() || isLoading}
              sx={{
                bgcolor: 'primary.main',
                color: 'white',
                width: 42,
                height: 42,
                alignSelf: { xs: 'flex-end', sm: 'auto' },
                '&:hover': { bgcolor: 'primary.dark' },
                '&.Mui-disabled': { bgcolor: 'action.disabledBackground' },
              }}
            >
              {isLoading ? <CircularProgress size={20} color="inherit" /> : <SendIcon />}
            </IconButton>
          </Box>
          <Typography variant="caption" color="text.disabled" sx={{ display: 'block', textAlign: 'center', mt: 1 }}>
            AI Tutor checks your materials first, then uses general knowledge or web search. Responses may not always be accurate.
          </Typography>
        </Paper>
      </Box>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteDialog.open}
        onClose={() => setDeleteDialog({ open: false, id: null })}
        PaperProps={{ sx: { borderRadius: 3, maxWidth: 360 } }}
      >
        <DialogTitle>Delete Chat?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This will permanently delete this conversation.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ p: 2, pt: 0 }}>
          <Button onClick={() => setDeleteDialog({ open: false, id: null })} sx={{ borderRadius: 2 }}>
            Cancel
          </Button>
          <Button variant="contained" color="error" onClick={handleDeleteSession} sx={{ borderRadius: 2 }}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AITutor;
