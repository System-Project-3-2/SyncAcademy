// SPDX-License-Identifier: MIT
/**
 * Chat Service
 * API calls for the AI Tutor
 */
import api, { handleSessionExpired } from './api';

const chatService = {
  /**
   * Send a message and receive the answer while it is being written.
   * Uses fetch because axios cannot read a streamed response in the browser.
   * @param {string} message - User's question
   * @param {string} [sessionId] - Existing session ID (null for new chat)
   * @param {(event: object) => void} [onEvent] - Receives route, token and reset events
   * @returns {Promise<{sessionId: string, message: object}>} the final saved answer
   */
  streamMessage: async (message, sessionId = null, onEvent = () => {}) => {
    const response = await fetch(`${api.defaults.baseURL}/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${localStorage.getItem('token')}`,
      },
      body: JSON.stringify({ message, sessionId }),
    });

    if (response.status === 401) handleSessionExpired();
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.message || 'Failed to get a response. Please try again.');
    }

    let result = null;
    const handleLine = (line) => {
      if (!line.trim()) return;
      const event = JSON.parse(line);
      if (event.type === 'error') throw new Error(event.message);
      if (event.type === 'done') result = event;
      else onEvent(event);
    };

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();
      lines.forEach(handleLine);
    }
    handleLine(buffer);

    if (!result) throw new Error('The connection closed before the answer finished. Please try again.');
    return result;
  },

  /** Load the AI model early so the first answer starts sooner */
  warmUp: () => api.post('/chat/warm-up').catch(() => {}),

  /** Get all chat sessions for the current user */
  getSessions: async () => {
    const { data } = await api.get('/chat/sessions');
    return data;
  },

  /** Get a single chat session with full message history */
  getSession: async (sessionId) => {
    const { data } = await api.get(`/chat/sessions/${sessionId}`);
    return data;
  },

  /** Delete a chat session */
  deleteSession: async (sessionId) => {
    const { data } = await api.delete(`/chat/sessions/${sessionId}`);
    return data;
  },

  /** Clear all chat sessions */
  clearSessions: async () => {
    const { data } = await api.delete('/chat/sessions');
    return data;
  },

  /** Check AI model health */
  checkHealth: async () => {
    const { data } = await api.get('/chat/health');
    return data;
  },
};

export default chatService;
