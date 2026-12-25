// SPDX-License-Identifier: MIT
import { render, screen } from '@testing-library/react';
import App from './App';

// PDF libraries need a real browser, so Jest can't load them
jest.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {} }));
jest.mock('jspdf', () => ({ jsPDF: jest.fn() }));

test('renders the sign in page', async () => {
  window.history.pushState({}, '', '/login');
  render(<App />);
  expect(await screen.findByRole('button', { name: /sign in/i })).toBeInTheDocument();
});
