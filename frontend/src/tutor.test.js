// SPDX-License-Identifier: MIT
import { TextDecoder, TextEncoder } from 'util';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { fakeApi, openPage, resetApp, signInAs } from './testUtils';

jest.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {} }));
jest.mock('jspdf', () => ({ jsPDF: jest.fn() }));

/** A streamed reply. Lines are cut in odd places, as they can be on a real network. */
const streamed = (events) => {
  const bytes = new TextEncoder().encode(events.map((e) => `${JSON.stringify(e)}\n`).join(''));
  const parts = [bytes.slice(0, 25), bytes.slice(25)];
  return {
    ok: true,
    status: 200,
    body: { getReader: () => ({ read: async () => ({ done: !parts.length, value: parts.shift() }) }) },
  };
};

beforeEach(() => {
  resetApp();
  signInAs('student');
  global.TextDecoder = TextDecoder;
  global.fetch = jest.fn();
  Element.prototype.scrollIntoView = jest.fn();
  fakeApi({ 'GET /chat/health': { healthy: true, modelLoaded: true } });
});

const ask = async (text) => {
  openPage('/student/ai-tutor');
  fireEvent.change(await screen.findByPlaceholderText('Ask me anything...'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
};

test('the question is sent and the finished answer is shown', async () => {
  fetch.mockResolvedValue(streamed([
    { type: 'route', route: 'materials' },
    { type: 'token', text: 'A heap keeps' },
    {
      type: 'done',
      sessionId: 's1',
      message: { role: 'assistant', content: 'A heap keeps its smallest key at the root.', ragMetadata: {} },
    },
  ]));
  await ask('What is a heap?');
  expect(await screen.findByText('A heap keeps its smallest key at the root.')).toBeInTheDocument();
  expect(screen.getByText('What is a heap?')).toBeInTheDocument();

  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe('http://localhost:5000/api/chat/stream');
  expect(options.headers.Authorization).toBe('Bearer test-token');
  expect(JSON.parse(options.body)).toEqual({ message: 'What is a heap?', sessionId: null });
});

test.each([
  ['the model stops during an answer', () => streamed([
    { type: 'token', text: 'A he' },
    { type: 'error', message: 'The AI model is offline' },
  ]), 'The AI model is offline'],
  ['the connection closes early', () => streamed([{ type: 'token', text: 'A he' }]), /connection closed/],
  ['the server refuses', () => ({ ok: false, status: 429, json: async () => ({ message: 'Too many questions' }) }), 'Too many questions'],
])('when %s, the reason is shown and the question is given back', async (_, reply, reason) => {
  fetch.mockResolvedValue(reply());
  await ask('What is a heap?');
  expect(await screen.findByText(reason)).toBeInTheDocument();
  await waitFor(() => expect(screen.getByPlaceholderText('Ask me anything...')).toHaveValue('What is a heap?'));
  expect(screen.queryByText('A he')).not.toBeInTheDocument();
});
