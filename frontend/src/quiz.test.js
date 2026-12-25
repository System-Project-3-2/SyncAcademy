// SPDX-License-Identifier: MIT
import { act, fireEvent, screen } from '@testing-library/react';
import { apiError, fakeApi, openPage, resetApp, signInAs } from './testUtils';

jest.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {} }));
jest.mock('jspdf', () => ({ jsPDF: jest.fn() }));

beforeEach(() => {
  resetApp();
  signInAs('student');
});
afterEach(() => jest.useRealTimers());

const quiz = {
  _id: 'q1',
  title: 'Heaps quiz',
  scheduleStatus: 'available',
  questionOrder: [1, 0],
  optionOrders: [[3, 2, 1, 0], [0, 1, 2, 3]],
  questions: [
    { questionText: 'Where is the smallest key?', options: ['Root', 'Leaf', 'Left', 'Right'] },
    { questionText: 'What is a heap used for?', options: ['Queues', 'Stacks', 'Graphs', 'Sets'] },
  ],
};
const result = {
  attempt: {
    percentage: 50, score: 1, totalMarks: 2, timeTaken: 65,
    answers: [{ questionIndex: 0, selectedAnswer: 0 }],
  },
};
const submissions = (calls) => calls.filter((c) => c.route.startsWith('POST /quizzes'));
const choose = async (option) => fireEvent.click(await screen.findByLabelText(option));
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Submit Quiz' }));

test('answers are sent with the shuffled order, and the score is shown', async () => {
  const calls = fakeApi({ 'GET /quizzes/q1': quiz, 'POST /quizzes/q1/attempt': result });
  openPage('/student/quizzes/q1/take');
  await choose('Root');
  await choose('Stacks');
  submit();
  expect(await screen.findByText('50%')).toBeInTheDocument();
  expect(screen.getByText('1 / 2 correct')).toBeInTheDocument();
  expect(submissions(calls)).toHaveLength(1);
  expect(submissions(calls)[0].body).toMatchObject({
    answers: [{ questionIndex: 0, selectedAnswer: 0 }, { questionIndex: 1, selectedAnswer: 1 }],
    questionOrder: quiz.questionOrder,
    optionOrders: quiz.optionOrders,
  });
});

test('unanswered questions need a confirmation', async () => {
  const calls = fakeApi({ 'GET /quizzes/q1': quiz, 'POST /quizzes/q1/attempt': result });
  openPage('/student/quizzes/q1/take');
  await choose('Root');
  submit();
  expect(await screen.findByText(/answered 1 out of 2 questions/)).toBeInTheDocument();
  expect(submissions(calls)).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'Submit Anyway' }));
  expect(await screen.findByText('50%')).toBeInTheDocument();
});

test('the answers are kept when submitting fails', async () => {
  fakeApi({
    'GET /quizzes/q1': quiz,
    'POST /quizzes/q1/attempt': apiError(403, 'This quiz has closed'),
  });
  openPage('/student/quizzes/q1/take');
  await choose('Root');
  await choose('Stacks');
  submit();
  expect(await screen.findByText('This quiz has closed')).toBeInTheDocument();
  expect(screen.getByLabelText('Root')).toBeChecked();
});

test('when time runs out the latest answers are submitted once', async () => {
  const calls = fakeApi({ 'GET /quizzes/q1': { ...quiz, timeLimit: 1 }, 'POST /quizzes/q1/attempt': result });
  jest.useFakeTimers();
  openPage('/student/quizzes/q1/take');
  await choose('Root');
  const wait = () => act(async () => { jest.advanceTimersByTime(1000); });
  for (let i = 0; i < 60 && !screen.queryByText('0:01'); i += 1) {
    await wait();
  }
  fireEvent.click(screen.getByLabelText('Stacks'));
  await wait();
  await wait();
  expect(submissions(calls)).toHaveLength(1);
  expect(submissions(calls)[0].body.answers).toHaveLength(2);
});

test('a quiz that has not started cannot be taken', async () => {
  fakeApi({ 'GET /quizzes/q1': { ...quiz, scheduleStatus: 'upcoming', questions: undefined } });
  openPage('/student/quizzes/q1/take');
  expect(await screen.findByText('This quiz is not yet available.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Submit Quiz' })).not.toBeInTheDocument();
});
