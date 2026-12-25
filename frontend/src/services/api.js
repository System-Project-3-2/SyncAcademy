// SPDX-License-Identifier: MIT
/**
 * API Configuration
 * Central configuration for axios instance with interceptors for auth
 */
import axios from 'axios';

const normalizeUrl = (url) => url?.replace(/\/+$/, '');

const isLocalHostname = (hostname) => {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
};

/**
 * Where the API is. On this computer that is the local backend. Anywhere else the
 * address comes from the build settings, or is /api on the website's own address.
 */
const resolveApiBaseUrl = () => {
  if (typeof window !== 'undefined' && isLocalHostname(window.location.hostname)) {
    return normalizeUrl(process.env.REACT_APP_LOCAL_API_BASE_URL || 'http://localhost:5000/api');
  }
  return normalizeUrl(
    process.env.REACT_APP_REMOTE_API_BASE_URL || process.env.REACT_APP_API_BASE_URL || '/api'
  );
};

// Create axios instance with base URL from environment variable
const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 600000, // 10 min — long enough for local LLM quiz generation
});

// Request interceptor - adds auth token to requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Token expired or invalid - clear storage and redirect to login
export const handleSessionExpired = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/login';
};

// Response interceptor - handles auth errors globally
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      handleSessionExpired();
    }
    return Promise.reject(error);
  }
);

export default api;
