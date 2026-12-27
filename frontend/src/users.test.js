// SPDX-License-Identifier: MIT
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { fakeApi, openPage, resetApp, signInAs } from './testUtils';

jest.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {} }));
jest.mock('jspdf', () => ({ jsPDF: jest.fn() }));

beforeEach(resetApp);

test('an account is deleted only after its email address is typed', async () => {
  const user = { _id: 'u7', name: 'Grace', email: 'grace@test', role: 'teacher', isVerified: true };
  const calls = fakeApi({
    'GET /admin/users': [user],
    'GET /admin/users/stats': { totalUsers: 1 },
    'DELETE /admin/users/u7': { message: 'User deleted successfully' },
  });
  const deleted = () => calls.some(({ route }) => route.startsWith('DELETE'));
  signInAs('admin');
  openPage('/admin/users');

  fireEvent.click(await screen.findByLabelText('Delete User'));
  expect(await screen.findByText(/go to a co-teacher/)).toBeInTheDocument();
  const button = screen.getByRole('button', { name: 'Delete' });
  expect(button).toBeDisabled();
  fireEvent.change(screen.getByLabelText(/to confirm/), { target: { value: 'grace' } });
  expect(button).toBeDisabled();
  expect(deleted()).toBe(false);

  fireEvent.change(screen.getByLabelText(/to confirm/), { target: { value: ' Grace@test ' } });
  fireEvent.click(button);
  await waitFor(() => expect(deleted()).toBe(true));
  expect(await screen.findByText('User deleted successfully')).toBeInTheDocument();
});
