// SPDX-License-Identifier: MIT
// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';
import { configure } from '@testing-library/react';

// The tests open the whole app, which is slow on a busy computer
jest.setTimeout(60000);
configure({ asyncUtilTimeout: 15000 });

// jsdom has no matchMedia. Every media query is answered with "no".
window.matchMedia = (query) => ({
  matches: false,
  media: query,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
});
