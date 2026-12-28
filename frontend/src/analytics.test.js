// SPDX-License-Identifier: MIT
/** Topics, recommendations and synthetic data, as teachers, students and admins see them. */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { apiError, fakeApi, openPage, resetApp, signInAs } from './testUtils';

jest.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {} }));
jest.mock('jspdf', () => ({ jsPDF: jest.fn() }));

beforeEach(resetApp);

test('a teacher confirms the suggested topics of a material', async () => {
  signInAs('teacher');
  const material = {
    _id: 'm1',
    title: 'Heap notes',
    courseNo: 'CSE-1',
    courseTitle: 'Data Structures',
    type: 'Slides',
    fileUrl: 'https://files.test/heap.pdf',
    uploadedBy: { _id: 'u1', name: 'Ada' },
    topicTags: [{ topicId: 'heaps', source: 'auto', confidence: 0.75 }],
  };
  const calls = fakeApi({
    'GET /materials': { data: [material], pagination: { page: 1, limit: 20, total: 1, pages: 1 } },
    'PUT /topic-tags/materials/m1/topic-tags': {},
  });
  openPage('/teacher/materials');
  fireEvent.click(await screen.findByText('CSE-1 • 1 material'));
  expect(await screen.findByText(/suggested, please check/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'View tags' }));
  expect(await screen.findByText('heaps (suggested)')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Confirm topics' }));
  await waitFor(() =>
    expect(calls.find((call) => call.route.startsWith('PUT'))?.body).toEqual({
      topicTags: [{ topicId: 'heaps', confidence: 0.9 }],
    })
  );
});

test('a question without a topic is flagged, also when its quiz is published', async () => {
  signInAs('teacher');
  const question = { questionText: 'Why?', options: ['a', 'b', 'c', 'd'], correctAnswer: 0, difficulty: 'easy' };
  fakeApi({
    'GET /quizzes/q1': {
      _id: 'q1',
      title: 'Trees',
      questions: [
        { ...question, _id: 'a', topicTags: [{ topicId: 'trees', source: 'manual' }] },
        { ...question, _id: 'b', topicTags: [] },
      ],
    },
    'PUT /quizzes/q1/publish': { validationWarning: { missingQuestionIndexes: [1] } },
  });
  openPage('/teacher/quizzes/q1/edit');
  expect(await screen.findByText('Needs a topic')).toBeInTheDocument();
  expect(screen.getByText('trees')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
  expect(await screen.findByText(/No topic for question 2/)).toBeInTheDocument();
});

test('a recommendation shows the numbers it was made from', async () => {
  signInAs('student');
  fakeApi({
    'GET /enrollments/my-courses': [{ _id: 'c1', courseNo: 'CSE-1', courseTitle: 'Data Structures' }],
    'GET /kt/insights/c1': {
      masterySummary: { overallMastery: 0.4, highRiskTopics: 1, averageConfidence: 0.6 },
      weakTopics: { items: [{ topicId: 'trees', weaknessScore: 0.8, reasonCodes: ['LOW_MASTERY'] }] },
      recommendations: {
        items: [
          {
            materialId: 'm1',
            title: 'Tree notes',
            topicId: 'trees',
            score: 0.72,
            matchedTopics: ['Trees'],
            reason: 'Trees: your mastery 20%, tag 90% sure',
          },
        ],
      },
    },
    'GET /kt/explainability/c1': {
      recommendationExplainability: { globalDrivers: [{ driver: 'Trees', meanContribution: 0.72 }] },
      topContributingActions: {
        increasedMastery: [],
        decreasedMastery: [{ action: 'Wrong quiz answer on Trees', contribution: -0.12 }],
      },
    },
  });
  openPage('/student/adaptive-recommendations');
  expect(await screen.findByText('Trees: your mastery 20%, tag 90% sure')).toBeInTheDocument();
  expect(screen.getByText(/Match: 72%/)).toBeInTheDocument();
  expect(await screen.findByText('Trees • 72.0%')).toBeInTheDocument();
  expect(screen.getByText(/Wrong quiz answer on Trees \(-12 points\)/)).toBeInTheDocument();
  expect(screen.getByText(/Raised your mastery: Nothing yet/)).toBeInTheDocument();
});

describe('dismissing a recommendation', () => {
  const material = { materialId: 'm1', title: 'Tree notes', topicId: 'trees', score: 0.7, reason: 'Weak' };
  const next = { materialId: 'm2', title: 'More on trees', topicId: 'trees', score: 0.5, reason: 'Weak' };

  /** A server that remembers what was dismissed. */
  const fakeServer = () => {
    let dismissed = false;
    return fakeApi({
      'GET /chat/health': { healthy: true, modelLoaded: true },
      'GET /enrollments/my-courses': [{ _id: 'c1', courseNo: 'CSE-1', courseTitle: 'Data Structures' }],
      'GET /kt/insights/c1': () => ({
        weakTopics: { items: [] },
        recommendations: { items: dismissed ? [next] : [material, next], dismissed: dismissed ? [material] : [] },
      }),
      'POST /kt/events': ({ metadata }) => {
        dismissed = metadata.recommendationAction === 'dismiss';
        return {};
      },
    });
  };

  test.each(['/student/adaptive-recommendations', '/student/ai-tutor'])('is remembered on %s', async (path) => {
    Element.prototype.scrollIntoView = jest.fn();
    signInAs('student');
    const calls = fakeServer();
    const { unmount } = openPage(path);
    expect(await screen.findByText('Tree notes')).toBeInTheDocument();
    fireEvent.click(screen.getAllByLabelText('Dismiss')[0]);
    await screen.findByLabelText('Recommend Tree notes again');
    expect(screen.getAllByLabelText('Dismiss')).toHaveLength(1);

    unmount();
    openPage(path);
    fireEvent.click(await screen.findByLabelText('Recommend Tree notes again'));
    await waitFor(() => expect(screen.getAllByLabelText('Dismiss')).toHaveLength(2));
    expect(screen.queryByText('Dismissed:')).not.toBeInTheDocument();
    const events = calls.filter((call) => call.route === 'POST /kt/events').map((call) => call.body);
    expect(events.map((event) => [event.courseId, event.materialId, event.metadata.recommendationAction])).toEqual([
      ['c1', 'm1', 'dismiss'],
      ['c1', 'm1', 'restore'],
    ]);
  });

  test('says so when it could not be saved', async () => {
    signInAs('student');
    fakeApi({
      'GET /enrollments/my-courses': [{ _id: 'c1', courseNo: 'CSE-1', courseTitle: 'Data Structures' }],
      'GET /kt/insights/c1': { recommendations: { items: [material] } },
      'POST /kt/events': apiError(500, 'No'),
    });
    openPage('/student/adaptive-recommendations');
    fireEvent.click(await screen.findByLabelText('Dismiss'));
    expect(await screen.findByText(/could not be updated/)).toBeInTheDocument();
    expect(screen.getByText('Tree notes')).toBeInTheDocument();
  });
});

test.each(['teacher', 'admin'])('recommendations are not offered to %ss', async (role) => {
  Element.prototype.scrollIntoView = jest.fn();
  signInAs(role);
  const calls = fakeApi({ 'GET /chat/health': { healthy: true, modelLoaded: true } });
  const { unmount } = openPage(`/${role}/ai-tutor`);
  expect(await screen.findByPlaceholderText('Ask me anything...')).toBeInTheDocument();
  expect(screen.getAllByText('Search Materials').length).toBeGreaterThan(0);
  expect(screen.queryByText(/Adaptive/)).not.toBeInTheDocument();
  expect(calls.map((call) => call.route)).not.toContain('GET /enrollments/my-courses');

  unmount();
  openPage(`/${role}/adaptive-recommendations`);
  expect(await screen.findByText('404')).toBeInTheDocument();
});

test('an admin repeats a synthetic dataset with its seed', async () => {
  signInAs('admin');
  const calls = fakeApi({
    'POST /admin/synthetic-data/generate': {
      namespace: 'synth-1',
      seed: '42',
      checksum: 'abc123',
      searchProblem: 'No embeddings',
      summary: { students: 60 },
      sampleAccounts: {},
    },
  });
  openPage('/admin/synthetic-data');
  fireEvent.change(await screen.findByLabelText('Seed (optional)'), { target: { value: '42' } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate Synthetic Dataset' }));
  expect(await screen.findByText('abc123')).toBeInTheDocument();
  expect(screen.getByText(/Synthetic data in namespace/)).toBeInTheDocument();
  expect(screen.getByText(/No embeddings/)).toBeInTheDocument();
  expect(calls.find((call) => call.route.startsWith('POST')).body.seed).toBe('42');
});
