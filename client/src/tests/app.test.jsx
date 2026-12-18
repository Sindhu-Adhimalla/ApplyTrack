import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderWithRouter(initialEntries = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

function setupDashboardFetchMock({ failFirstKanbanMove = false } = {}) {
  let failKanban = failFirstKanbanMove;

  let resumesStore = [
    {
      _id: 'res1',
      title: 'MERN Intern Resume',
      versionTag: 'v1',
      resumeLink: 'https://example.com/resume.pdf',
      fileName: 'mern-v1.pdf',
      storedFileName: 'stored-mern-v1.pdf',
      notes: 'Initial notes',
      usedBy: [
        {
          _id: 'app1',
          company: 'Frigga Cloud',
          role: 'Software Developer Intern',
          status: 'Interview',
        },
      ],
    },
  ];

  let appsStore = [
    {
      _id: 'app1',
      company: 'Frigga Cloud',
      role: 'Software Developer Intern',
      status: 'Interview',
      dateApplied: '2026-12-10T00:00:00.000Z',
      jobLink: 'https://friggacloud.com',
      notes: 'MERN assessment',
      followUpDate: '2020-01-01T00:00:00.000Z',
      followUpNote: 'Follow up with HR',
      followUpCompleted: false,
      resume: resumesStore[0],
      interviewPrep: {
        interviewDateTime: null,
        rounds: [
          {
            _id: 'r1',
            title: 'Tech Round 1',
            roundType: 'Technical',
            status: 'Scheduled',
            notes: 'Old round notes',
          },
        ],
        technicalQuestions: [],
        hrQuestions: [],
        feedbackNotes: '',
      },
    },
    {
      _id: 'app2',
      company: 'Nova Labs',
      role: 'Frontend Engineer',
      status: 'Applied',
      dateApplied: '2026-12-09T00:00:00.000Z',
      jobLink: '',
      notes: '',
      followUpDate: '2099-01-01T00:00:00.000Z',
      followUpNote: 'Check recruiter reply',
      followUpCompleted: false,
    },
  ];

  const tasksStore = [
    {
      _id: 'task1',
      application: {
        _id: 'app1',
        company: 'Frigga Cloud',
        role: 'Software Developer Intern',
        status: 'Interview',
      },
      title: 'Complete HackerRank Coding Test',
      category: 'Coding Test',
      dueDate: '2026-12-25T00:00:00.000Z',
      completed: false,
    },
  ];

  function computeStats() {
    const stats = {
      Total: 0,
      Applied: 0,
      Assessment: 0,
      Interview: 0,
      Offer: 0,
      Rejected: 0,
      overdueFollowUps: 0,
      upcomingFollowUps: 0,
    };
    for (const item of appsStore) {
      stats.Total += 1;
      stats[item.status] += 1;
      if (item.followUpDate && !item.followUpCompleted) {
        if (new Date(item.followUpDate) < new Date('2026-12-18T00:00:00.000Z')) {
          stats.overdueFollowUps += 1;
        } else {
          stats.upcomingFollowUps += 1;
        }
      }
    }
    return stats;
  }

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
    const target = String(url);
    const method = options.method || 'GET';

    if (target.endsWith('/auth/me')) {
      return jsonResponse({
        user: { id: 'u1', name: 'Adhimalla Sindhu', email: 'sindhu@example.com' },
      });
    }

    if (target.endsWith('/resumes') && method === 'GET') {
      return jsonResponse({
        resumes: resumesStore,
        storage: { usedBytes: 1024, quotaBytes: 26214400 },
      });
    }

    if (target.endsWith('/resumes/res1') && method === 'PUT') {
      const body = options.body;
      const updatedTitle = body.get('title');
      const updatedVersion = body.get('versionTag');
      resumesStore = resumesStore.map((r) =>
        r._id === 'res1' ? { ...r, title: updatedTitle, versionTag: updatedVersion } : r
      );
      return jsonResponse({ message: 'Resume updated', resume: resumesStore[0] });
    }

    if (target.endsWith('/resumes/res1/download') && method === 'GET') {
      return jsonResponse({ message: 'Uploaded resume file is missing from storage.' }, 404);
    }

    if (target.endsWith('/applications/analytics') && method === 'GET') {
      return jsonResponse({
        summary: {
          totalApplications: appsStore.length,
          byStatus: computeStats(),
          interviewConversionRate: 50,
          rejectionRate: 0,
          offerRate: 0,
        },
        monthlyTrends: [
          { month: '2026-12', label: 'Dec 2026', count: appsStore.length, interviews: 1 },
        ],
        companyStats: [
          {
            company: 'Frigga Cloud',
            total: 1,
            Applied: 0,
            Assessment: 0,
            Interview: 1,
            Offer: 0,
            Rejected: 0,
          },
        ],
        resumeStats: [
          {
            resumeId: 'res1',
            title: 'MERN Intern Resume',
            versionTag: 'v1',
            applicationsCount: 1,
            interviewOrOfferCount: 1,
          },
        ],
      });
    }

    if (target.includes('/applications') && method === 'GET') {
      const parsed = new URL(target, 'http://localhost');
      const search = (parsed.searchParams.get('search') || '').toLowerCase();
      const status = parsed.searchParams.get('status') || 'All';
      const filtered = appsStore.filter((item) => {
        const matchesStatus = status === 'All' || item.status === status;
        const matchesSearch =
          !search ||
          item.company.toLowerCase().includes(search) ||
          item.role.toLowerCase().includes(search);
        return matchesStatus && matchesSearch;
      });
      return jsonResponse({ applications: filtered, stats: computeStats() });
    }

    if (target.endsWith('/applications/app2/status') && method === 'PATCH') {
      if (failKanban) {
        failKanban = false;
        return jsonResponse({ message: 'Server error while moving stage' }, 500);
      }
      const body = JSON.parse(options.body);
      appsStore = appsStore.map((item) =>
        item._id === 'app2' ? { ...item, status: body.status } : item
      );
      const updated = appsStore.find((item) => item._id === 'app2');
      return jsonResponse({
        message: `Moved Nova Labs to ${body.status}`,
        application: updated,
        stats: computeStats(),
      });
    }

    if (target.endsWith('/applications/app1/follow-up') && method === 'PATCH') {
      const body = JSON.parse(options.body);
      appsStore = appsStore.map((item) =>
        item._id === 'app1' ? { ...item, followUpCompleted: body.followUpCompleted } : item
      );
      const updated = appsStore.find((item) => item._id === 'app1');
      return jsonResponse({ application: updated, stats: computeStats() });
    }

    if (target.endsWith('/applications/app1/interview-prep') && method === 'PUT') {
      const body = JSON.parse(options.body);
      appsStore = appsStore.map((item) =>
        item._id === 'app1'
          ? { ...item, interviewPrep: { ...item.interviewPrep, ...body } }
          : item
      );
      const updated = appsStore.find((item) => item._id === 'app1');
      return jsonResponse({ message: 'Saved', application: updated });
    }

    if (target.includes('/tasks') && method === 'GET') {
      return jsonResponse({
        tasks: tasksStore,
        summary: {
          total: tasksStore.length,
          pending: tasksStore.length,
          overdue: 0,
          completed: 0,
        },
      });
    }

    return jsonResponse({ message: 'Not found' }, 404);
  });
}

describe('Auth Pages Validation & Flows', () => {
  it('shows validation errors on empty login submit and logs in successfully', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const target = String(url);
      if (target.endsWith('/auth/login')) {
        return jsonResponse({
          token: 'fake-jwt-token',
          user: { id: 'u1', name: 'Adhimalla Sindhu', email: 'sindhu@example.com' },
        });
      }
      if (target.includes('/resumes')) {
        return jsonResponse({ resumes: [], storage: { usedBytes: 0, quotaBytes: 26214400 } });
      }
      if (target.includes('/applications')) {
        return jsonResponse({
          applications: [],
          stats: {
            Total: 0,
            Applied: 0,
            Assessment: 0,
            Interview: 0,
            Offer: 0,
            Rejected: 0,
            overdueFollowUps: 0,
            upcomingFollowUps: 0,
          },
        });
      }
      return jsonResponse({ message: 'Not found' }, 404);
    });

    renderWithRouter(['/login']);

    await user.click(screen.getByRole('button', { name: /log in/i }));
    expect(screen.getByText('Email address is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email address/i), 'sindhu@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /log in/i }));

    await waitFor(() => {
      expect(screen.getByText('Application Dashboard')).toBeInTheDocument();
    });
  });

  it('validates registration fields including password confirmation', async () => {
    const user = userEvent.setup();
    renderWithRouter(['/register']);

    await user.type(screen.getByLabelText(/full name/i), 'Sindhu');
    await user.type(screen.getByLabelText(/email address/i), 'sindhu@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'Secret123');
    await user.type(screen.getByLabelText(/confirm password/i), 'Different123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
  });
});

describe('Dashboard Features & Edge Cases', () => {
  it('displays upcoming and overdue follow-ups and supports completion and reopen actions', async () => {
    const user = userEvent.setup();
    localStorage.setItem('jap_auth_token', 'valid-token');
    setupDashboardFetchMock();

    renderWithRouter(['/']);

    await waitFor(() => {
      expect(screen.getAllByText('Frigga Cloud').length).toBeGreaterThan(0);
    });

    expect(screen.getByText('1 Overdue')).toBeInTheDocument();
    expect(screen.getByText('1 Upcoming')).toBeInTheDocument();

    const markButtons = screen.getAllByRole('button', { name: /mark completed/i });
    await user.click(markButtons[0]);

    await waitFor(() => {
      expect(screen.queryByText('1 Overdue')).not.toBeInTheDocument();
      expect(screen.getByText('1 Completed')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /show completed/i }));
    await user.click(screen.getByRole('button', { name: /reopen reminder/i }));

    await waitFor(() => {
      expect(screen.getByText('1 Overdue')).toBeInTheDocument();
    });
  });

  it('handles Kanban stage failures without falsely updating UI and succeeds on retry', async () => {
    const user = userEvent.setup();
    localStorage.setItem('jap_auth_token', 'valid-token');
    setupDashboardFetchMock({ failFirstKanbanMove: true });

    renderWithRouter(['/']);

    await waitFor(() => {
      expect(screen.getAllByText('Nova Labs').length).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'Kanban Board' }));
    await waitFor(() => {
      expect(screen.getByTestId('kanban-column-Assessment')).toBeInTheDocument();
    });

    const stageSelect = screen.getByLabelText('Move Nova Labs Frontend Engineer stage');
    await user.selectOptions(stageSelect, 'Assessment');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Server error while moving stage');
    });
    expect(stageSelect).toHaveValue('Applied');
    expect(screen.getByTestId('stat-count-Assessment')).toHaveTextContent('0');

    await user.selectOptions(stageSelect, 'Assessment');
    await waitFor(() => {
      expect(screen.getByTestId('stat-count-Assessment')).toHaveTextContent('1');
    });
  });

  it('edits interview round notes and preserves interview preparation data', async () => {
    const user = userEvent.setup();
    localStorage.setItem('jap_auth_token', 'valid-token');
    setupDashboardFetchMock();

    renderWithRouter(['/']);

    await waitFor(() => {
      expect(screen.getAllByText('Frigga Cloud').length).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: /view frigga cloud/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('tab', { name: /interview prep/i }));

    const roundNotesInput = within(dialog).getByLabelText(/round notes/i);
    await user.clear(roundNotesInput);
    await user.type(roundNotesInput, 'Updated round notes with DSA topics');
    await user.click(within(dialog).getByRole('button', { name: /save interview prep/i }));

    await waitFor(() => {
      expect(within(dialog).getByText('Interview preparation saved.')).toBeInTheDocument();
    });
  });

  it('edits resumes, shows download error alerts, and renders Analytics & Tasks tabs', async () => {
    const user = userEvent.setup();
    localStorage.setItem('jap_auth_token', 'valid-token');
    setupDashboardFetchMock();

    renderWithRouter(['/']);

    await waitFor(() => {
      expect(screen.getAllByText('Frigga Cloud').length).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'Resumes' }));
    await waitFor(() => {
      expect(screen.getByText('MERN Intern Resume')).toBeInTheDocument();
    });
    expect(screen.getByTestId('resume-storage-usage')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /edit mern intern resume/i }));
    const titleInput = screen.getByLabelText(/resume title/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'MERN Resume Edited');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByText('MERN Resume Edited')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /download mern-v1\.pdf/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Uploaded resume file is missing from storage.'
      );
    });

    await user.click(screen.getByRole('button', { name: 'Analytics' }));
    await waitFor(() => {
      expect(screen.getByTestId('analytics-interview-rate')).toHaveTextContent('50%');
    });

    await user.click(screen.getByRole('button', { name: 'Tasks & Deadlines' }));
    await waitFor(() => {
      expect(screen.getByText('Complete HackerRank Coding Test')).toBeInTheDocument();
    });
  });
});
