// SPDX-License-Identifier: MIT
import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/inter'; // served with the website, not by Google
import './index.css';
import App from './App';

// Restore deep-link route when static hosts bounce unknown paths to '/'.
if (typeof window !== 'undefined') {
  const pendingPath = sessionStorage.getItem('spa-redirect-path');
  if (pendingPath) {
    sessionStorage.removeItem('spa-redirect-path');
    window.history.replaceState(null, '', pendingPath);
  }
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
