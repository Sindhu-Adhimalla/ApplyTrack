import { useCallback, useEffect, useState } from 'react';
import { ApiError, tasksApi } from '../api/client.js';
import {
  TASK_CATEGORIES,
  formatDisplayDate,
  isOverdueDate,
} from '../utils/applications.js';

export default function TasksManagerView({ applications, onTasksChanged }) {
  const [tasks, setTasks] = useState([]);
  const [summary, setSummary] = useState({ total: 0, pending: 0, overdue: 0, completed: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('all');

  const [applicationId, setApplicationId] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Online Assessment');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [togglingId, setTogglingId] = useState(null);

  useEffect(() => {
    if (!applicationId && applications.length > 0) {
      setApplicationId(applications[0]._id);
    }
  }, [applications, applicationId]);

  const loadTasks = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const completedParam =
          statusFilter === 'pending' ? 'false' : statusFilter === 'completed' ? 'true' : '';
        const data = await tasksApi.list(
          { category: categoryFilter, completed: completedParam },
          signal
        );
        setTasks(data.tasks || []);
        setSummary(data.summary || { total: 0, pending: 0, overdue: 0, completed: 0 });
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setError(err.message || 'Failed to load tasks.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [categoryFilter, statusFilter]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadTasks(controller.signal);
    return () => controller.abort();
  }, [loadTasks]);

  async function handleCreateTask(event) {
    event.preventDefault();
    setFormError('');
    if (!applicationId) {
      setFormError('Please select a job application first.');
      return;
    }
    if (!title.trim()) {
      setFormError('Task title is required.');
      return;
    }

    setSubmitting(true);
    try {
      await tasksApi.create({
        application: applicationId,
        title: title.trim(),
        category,
        dueDate: dueDate || null,
        notes: notes.trim(),
      });
      setTitle('');
      setDueDate('');
      setNotes('');
      await loadTasks();
      onTasksChanged?.();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create task.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(taskId) {
    setTogglingId(taskId);
    try {
      await tasksApi.toggle(taskId);
      await loadTasks();
      onTasksChanged?.();
    } catch (err) {
      setError(err.message || 'Failed to update task.');
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDelete(taskId) {
    setTogglingId(taskId);
    try {
      await tasksApi.remove(taskId);
      await loadTasks();
      onTasksChanged?.();
    } catch (err) {
      setError(err.message || 'Failed to delete task.');
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <section aria-label="Application task management" className="form-stack">
      <div className="analytics-grid">
        <div className="stat-card">
          <div className="stat-label">Total Tasks</div>
          <div className="stat-value">{summary.total}</div>
        </div>
        <div className="stat-card stat-card--Applied">
          <div className="stat-label">Pending</div>
          <div className="stat-value">{summary.pending}</div>
        </div>
        <div className="stat-card stat-card--Rejected">
          <div className="stat-label">Overdue Deadlines</div>
          <div className="stat-value">{summary.overdue}</div>
        </div>
        <div className="stat-card stat-card--Offer">
          <div className="stat-label">Completed</div>
          <div className="stat-value">{summary.completed}</div>
        </div>
      </div>

      <div className="analytics-card">
        <h3>Add Assessment, Coding Test, or Preparation Task</h3>
        {applications.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>
            Add a job application first before creating application tasks or deadlines.
          </p>
        ) : (
          <form className="form-stack" onSubmit={handleCreateTask} noValidate>
            {formError && (
              <div className="alert alert-error" role="alert">
                <span>{formError}</span>
              </div>
            )}

            <div className="form-row">
              <div className="form-field">
                <label htmlFor="task-app">Application *</label>
                <select
                  id="task-app"
                  value={applicationId}
                  onChange={(e) => setApplicationId(e.target.value)}
                  disabled={submitting}
                >
                  {applications.map((app) => (
                    <option key={app._id} value={app._id}>
                      {app.company} — {app.role}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="task-category">Category</label>
                <select
                  id="task-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={submitting}
                >
                  {TASK_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-field">
                <label htmlFor="task-title">Task / Deadline Title *</label>
                <input
                  id="task-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Complete HackerRank Online Assessment"
                  disabled={submitting}
                />
              </div>

              <div className="form-field">
                <label htmlFor="task-due">Deadline Date</label>
                <input
                  id="task-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  disabled={submitting}
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="task-notes">Notes (optional)</label>
              <input
                id="task-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Duration, submission portal link, required documents..."
                disabled={submitting}
              />
            </div>

            <div>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Adding Task...' : '+ Add Task'}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="filter-bar">
        <div className="status-pills" role="group" aria-label="Filter tasks by category">
          {['All', ...TASK_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              className={`pill-btn ${categoryFilter === cat ? 'active' : ''}`}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="status-pills" role="group" aria-label="Filter tasks by completion">
          {[
            { key: 'all', label: 'All' },
            { key: 'pending', label: 'Pending' },
            { key: 'completed', label: 'Completed' },
          ].map((opt) => (
            <button
              key={opt.key}
              type="button"
              className={`pill-btn ${statusFilter === opt.key ? 'active' : ''}`}
              onClick={() => setStatusFilter(opt.key)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="panel state-box">
          <div className="spinner" />
          <p>Loading tasks and deadlines...</p>
        </div>
      ) : error ? (
        <div className="panel state-box" role="alert">
          <p>{error}</p>
        </div>
      ) : tasks.length === 0 ? (
        <div className="panel state-box">
          <h3>No tasks found</h3>
          <p>Add assessment deadlines, coding tests, or prep tasks above to stay on schedule.</p>
        </div>
      ) : (
        <div className="panel">
          {tasks.map((task) => {
            const overdue = !task.completed && isOverdueDate(task.dueDate);
            return (
              <div
                key={task._id}
                className={`task-row ${task.completed ? 'task-row--completed' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                  <input
                    type="checkbox"
                    checked={task.completed}
                    disabled={togglingId === task._id}
                    onChange={() => handleToggle(task._id)}
                    aria-label={`Toggle task ${task.title}`}
                    style={{ marginTop: '0.3rem', width: '16px', height: '16px' }}
                  />
                  <div>
                    <div
                      style={{
                        fontWeight: 700,
                        textDecoration: task.completed ? 'line-through' : 'none',
                      }}
                    >
                      {task.title}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        gap: '0.45rem',
                        flexWrap: 'wrap',
                        marginTop: '0.3rem',
                      }}
                    >
                      <span className="tag-chip">{task.category}</span>
                      {task.application && (
                        <span className="tag-chip tag-chip-neutral">
                          {task.application.company} — {task.application.role}
                        </span>
                      )}
                      {task.dueDate && (
                        <span
                          className={`reminder-pill ${
                            task.completed
                              ? 'reminder-pill--completed'
                              : overdue
                              ? 'reminder-pill--overdue'
                              : 'reminder-pill--upcoming'
                          }`}
                        >
                          {overdue ? 'Overdue' : 'Due'} · {formatDisplayDate(task.dueDate)}
                        </span>
                      )}
                    </div>
                    {task.notes && (
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                        {task.notes}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-ghost btn-ghost-danger"
                  disabled={togglingId === task._id}
                  onClick={() => handleDelete(task._id)}
                >
                  Delete
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
