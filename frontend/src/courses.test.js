// SPDX-License-Identifier: MIT
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { fakeApi, openPage, resetApp, signInAs } from './testUtils';

jest.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {} }));
jest.mock('jspdf', () => ({ jsPDF: jest.fn() }));

beforeEach(resetApp);

test('special characters in the student filter are plain text', async () => {
  signInAs('teacher');
  fakeApi({
    'GET /enrollments/course/c1/students': {
      course: { courseNo: 'CSE-1', courseTitle: 'Data Structures' },
      students: [{ _id: 's1', name: 'Bea (Section A)', email: 'bea@test' }, { _id: 's2', name: 'Cid', email: 'cid@test' }],
    },
  });
  openPage('/teacher/courses/c1/students');
  expect(await screen.findByText('Cid')).toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText(/search/i), { target: { value: '(' } });
  expect(screen.getByText('Bea (Section A)')).toBeInTheDocument();
  expect(screen.queryByText('Cid')).not.toBeInTheDocument();
});

test('clearing the course filters loads every course again', async () => {
  signInAs('admin');
  const calls = fakeApi({
    'GET /courses': { data: [], pagination: { page: 1, limit: 20, total: 0, pages: 0 } },
  });
  const requests = () => calls.filter((c) => c.route === 'GET /courses').map((c) => c.params);
  openPage('/admin/courses');
  fireEvent.change(await screen.findByPlaceholderText(/search/i), { target: { value: 'heaps' } });
  fireEvent.click(screen.getByRole('button', { name: /^(search|apply)$/i }));
  await waitFor(() => expect(requests()).toEqual([{ page: 1, limit: 20 }, { page: 1, limit: 20, search: 'heaps' }]));
  fireEvent.click(screen.getByRole('button', { name: 'Clear All' }));
  await waitFor(() => expect(requests()).toHaveLength(3));
  expect(requests()[2]).toEqual({ page: 1, limit: 20 });
});
