// SPDX-License-Identifier: MIT
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { apiError, fakeApi, openPage, resetApp, signInAs } from './testUtils';

jest.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {} }));
jest.mock('jspdf', () => ({ jsPDF: jest.fn() }));

beforeEach(resetApp);

const signIn = async () => {
  openPage('/login');
  fireEvent.change(await screen.findByLabelText(/email address/i), { target: { value: 'ada@test' } });
  fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'secret' } });
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
};

test('signing in saves the session and opens the dashboard of the role', async () => {
  const calls = fakeApi({
    'POST /auth/login': { token: 'new-token', user: { _id: 'u1', name: 'Ada', role: 'student' } },
  });
  await signIn();
  await waitFor(() => expect(window.location.pathname).toBe('/student/dashboard'));
  expect(calls[0]).toMatchObject({ route: 'POST /auth/login', body: { email: 'ada@test', password: 'secret' } });
  expect(localStorage.getItem('token')).toBe('new-token');
});

test('a wrong password shows the reason and stays on the page', async () => {
  fakeApi({ 'POST /auth/login': apiError(400, 'Invalid email or password') });
  await signIn();
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  expect(window.location.pathname).toBe('/login');
  expect(localStorage.getItem('token')).toBeNull();
});

test('an unverified account is sent to email verification', async () => {
  fakeApi({ 'POST /auth/login': apiError(403, 'Verify your email first', 'EMAIL_NOT_VERIFIED') });
  await signIn();
  await waitFor(() => expect(window.location.pathname).toBe('/register'));
});

test('protected pages send visitors to the sign in page', async () => {
  fakeApi();
  openPage('/student/search');
  expect(await screen.findByRole('button', { name: /sign in/i })).toBeInTheDocument();
  expect(window.location.pathname).toBe('/login');
});

test.each([
  ['student', '/admin/users'],
  ['student', '/teacher/dashboard'],
  ['teacher', '/admin/users'],
])('a %s who opens %s lands on their own dashboard', async (role, path) => {
  fakeApi();
  signInAs(role);
  openPage(path);
  await waitFor(() => expect(window.location.pathname).toBe(`/${role}/dashboard`));
});
