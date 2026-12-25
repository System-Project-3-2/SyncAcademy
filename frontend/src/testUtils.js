// SPDX-License-Identifier: MIT
/**
 * Opens the real app in Jest with a fake API, so no backend is needed.
 * Each test file must mock pdfjs-dist and jspdf, which need a real browser.
 */
import { render } from '@testing-library/react';
import { toast } from 'react-hot-toast';
import App from './App';
import api from './services/api';

/**
 * Answer API calls from a table such as { 'GET /quizzes/q1': quiz }.
 * A value can be a function of the request body. Use apiError() for a failure.
 * Any other call gets an empty list. Returns the calls that were made.
 */
export const fakeApi = (replies = {}) => {
  const calls = [];
  api.defaults.adapter = async (config) => {
    const route = `${config.method.toUpperCase()} ${config.url}`;
    const body = config.data ? JSON.parse(config.data) : undefined;
    calls.push({ route, body, params: config.params });

    const reply = typeof replies[route] === 'function' ? replies[route](body) : replies[route] ?? [];
    if (reply.errorStatus) {
      const response = { status: reply.errorStatus, data: reply.data };
      throw Object.assign(new Error(`HTTP ${reply.errorStatus}`), { response });
    }
    return { data: reply, status: 200, statusText: 'OK', headers: {}, config };
  };
  return calls;
};

export const apiError = (errorStatus, message, code) => ({ errorStatus, data: { message, code } });

export const signInAs = (role) => {
  localStorage.setItem('token', 'test-token');
  localStorage.setItem('user', JSON.stringify({ _id: 'u1', name: 'Ada', email: 'ada@test', role }));
};

export const openPage = (path) => {
  window.history.pushState({}, '', path);
  return render(<App />);
};

/** Forget the signed-in user and messages of the previous test. */
export const resetApp = () => {
  localStorage.clear();
  toast.remove();
};
