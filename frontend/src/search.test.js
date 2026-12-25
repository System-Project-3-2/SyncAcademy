// SPDX-License-Identifier: MIT
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { apiError, fakeApi, openPage, resetApp, signInAs } from './testUtils';

jest.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {} }));
jest.mock('jspdf', () => ({ jsPDF: jest.fn() }));

beforeEach(() => {
  resetApp();
  signInAs('student');
});

const material = (n) => ({
  materialId: `m${n}`,
  title: `Heaps part ${n}`,
  type: 'Lecture Slide',
  courseNo: 'CSE-1',
  courseTitle: 'Data Structures',
  fileUrl: 'https://files.test/heaps.pdf',
  similarity: 0.9,
  matches: [],
});

const search = async (text) => {
  openPage('/student/search');
  fireEvent.change(await screen.findByPlaceholderText(/search for materials/i), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
};
const searches = (calls) => calls.filter((c) => c.route === 'POST /search');

test('results are listed, five to a page', async () => {
  const results = [1, 2, 3, 4, 5, 6].map(material);
  const calls = fakeApi({ 'POST /search': results });
  await search('priority queue');
  expect(await screen.findByText(/Found 6 material\(s\) — Page 1 of 2/)).toBeInTheDocument();
  expect(searches(calls)[0].body).toEqual({ query: 'priority queue' });
  expect(screen.queryByText('Heaps part 6')).not.toBeInTheDocument();
});

test('a search that finds nothing says so', async () => {
  fakeApi();
  await search('unrelated topic');
  expect(await screen.findByRole('heading', { name: 'No relevant results found' })).toBeInTheDocument();
});

test('a query that is too short is not sent', async () => {
  const calls = fakeApi();
  await search('ab');
  expect(await screen.findByText(/at least 3 characters/)).toBeInTheDocument();
  expect(searches(calls)).toEqual([]);
});

test('a failed search shows the reason', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  fakeApi({ 'POST /search': apiError(503, 'The search service is not running') });
  await search('priority queue');
  expect(await screen.findByText('The search service is not running')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Search' })).toBeEnabled());
  console.error.mockRestore();
});
