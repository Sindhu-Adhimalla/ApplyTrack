import { useCallback, useEffect, useState } from 'react';
import { ApiError, applicationsApi, resumesApi, tasksApi } from '../api/client.js';
import {
  INTERVIEW_ROUND_STATUSES,
  INTERVIEW_ROUND_TYPES,
  TASK_CATEGORIES,
  formatDisplayDate,
  formatDisplayDateTime,
  getFollowUpState,
  isOverdueDate,
  toInputDateTimeValue,
} from '../utils/applications.js';

const MAX_INTERVIEW_ROUNDS = 20;
const MAX_PREP_QUESTIONS = 50;

function createInitialPrep(application) {
  const prep = application?.interviewPrep || {};
  return {
    interviewDateTime: toInputDateTimeValue(prep.interviewDateTime),
    rounds: Array.isArray(prep.rounds) ? prep.rounds : [],
    technicalQuestions: Array.isArray(prep.technicalQuestions) ? prep.technicalQuestions : [],
    hrQuestions: Array.isArray(prep.hrQuestions) ? prep.hrQuestions : [],
    feedbackNotes: prep.feedbackNotes || '',
  };
}

export default function ApplicationDetailModal({
  application,
  onClose,
  onEdit,
  onDelete,
  onApplicationUpdated,
  onCompleteFollowUp,
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [downloadError, setDownloadError] = useState('');
  const [downloadingResume, setDownloadingResume] = useState(false);

  // Interview Prep state
  const [prep, setPrep] = useState(() => createInitialPrep(application));
  const [newRoundTitle, setNewRoundTitle] = useState('');
  const [newRoundType, setNewRoundType] = useState('Technical');
  const [newRoundDateTime, setNewRoundDateTime] = useState('');
  const [newRoundNotes, setNewRoundNotes] = useState('');
  const [newTechQ, setNewTechQ] = useState('');
  const [newTechAns, setNewTechAns] = useState('');
  const [newHrQ, setNewHrQ] = useState('');
  const [newHrAns, setNewHrAns] = useState('');
  const [prepSaving, setPrepSaving] = useState(false);
  const [prepMessage, setPrepMessage] = useState('');
  const [prepError, setPrepError] = useState('');

  // Application tasks state
  const [tasks, setTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCategory, setTaskCategory] = useState('Online Assessment');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskSaving, setTaskSaving] = useState(false);
  const [taskError, setTaskError] = useState('');

  useEffect(() => {
    setActiveTab('overview');
    setPrepMessage('');
    setPrepError('');
    setTaskError('');
    setDownloadError('');
  }, [application?._id]);

  useEffect(() => {
    if (application) {
      setPrep(createInitialPrep(application));
    }
  }, [application]);

  const loadAppTasks = useCallback(async () => {
    if (!application?._id) return;
    setTasksLoading(true);
    try {
      const res = await tasksApi.list({ applicationId: application._id });
      setTasks(res.tasks || []);
    } catch (err) {
      setTaskError(err.message || 'Unable to load application tasks.');
    } finally {
      setTasksLoading(false);
    }
  }, [application?._id]);

  useEffect(() => {
    if (application?._id && activeTab === 'tasks') {
      loadAppTasks();
    }
  }, [application?._id, activeTab, loadAppTasks]);

  if (!application) return null;

  const followUpState = getFollowUpState(application);

  async function handleDownloadResume() {
    if (!application.resume?._id) return;
    setDownloadError('');
    setDownloadingResume(true);
    try {
      await resumesApi.download(
        application.resume._id,
        application.resume.fileName || `${application.resume.title}.pdf`
      );
    } catch (err) {
      setDownloadError(err.message || 'Unable to download resume file.');
    } finally {
      setDownloadingResume(false);
    }
  }

  function handleAddRound() {
    if (!newRoundTitle.trim()) {
      setPrepError('Enter a round title before adding.');
      return;
    }
    if (prep.rounds.length >= MAX_INTERVIEW_ROUNDS) {
      setPrepError(`You can track up to ${MAX_INTERVIEW_ROUNDS} interview rounds.`);
      return;
    }
    setPrepError('');
    setPrep((prev) => ({
      ...prev,
      rounds: [
        ...prev.rounds,
        {
          title: newRoundTitle.trim(),
          roundType: newRoundType,
          dateTime: newRoundDateTime ? new Date(newRoundDateTime).toISOString() : null,
          status: 'Scheduled',
          notes: newRoundNotes.trim(),
        },
      ],
    }));
    setNewRoundTitle('');
    setNewRoundDateTime('');
    setNewRoundNotes('');
  }

  function handleAddQuestion(field, qText, aText, clearFn) {
    if (!qText.trim()) {
      setPrepError('Enter a question before adding.');
      return;
    }
    if (prep[field].length >= MAX_PREP_QUESTIONS) {
      setPrepError(`You can track up to ${MAX_PREP_QUESTIONS} questions per section.`);
      return;
    }
    setPrepError('');
    setPrep((prev) => ({
      ...prev,
      [field]: [
        ...prev[field],
        { question: qText.trim(), answer: aText.trim(), practiced: false },
      ],
    }));
    clearFn();
  }

  async function handleSavePrep(event) {
    event.preventDefault();
    setPrepSaving(true);
    setPrepError('');
    setPrepMessage('');
    try {
      const payload = {
        interviewDateTime: prep.interviewDateTime
          ? new Date(prep.interviewDateTime).toISOString()
          : null,
        rounds: prep.rounds,
        technicalQuestions: prep.technicalQuestions,
        hrQuestions: prep.hrQuestions,
        feedbackNotes: prep.feedbackNotes,
      };
      const res = await applicationsApi.updateInterviewPrep(application._id, payload);
      setPrepMessage('Interview preparation saved.');
      onApplicationUpdated?.(res.application);
    } catch (err) {
      setPrepError(err instanceof ApiError ? err.message : 'Unable to save interview prep.');
    } finally {
      setPrepSaving(false);
    }
  }

  async function handleAddTask(event) {
    event.preventDefault();
    if (!taskTitle.trim()) {
      setTaskError('Task title is required.');
      return;
    }
    setTaskSaving(true);
    setTaskError('');
    try {
      await tasksApi.create({
        application: application._id,
        title: taskTitle.trim(),
        category: taskCategory,
        dueDate: taskDueDate || null,
      });
      setTaskTitle('');
      setTaskDueDate('');
      await loadAppTasks();
    } catch (err) {
      setTaskError(err instanceof ApiError ? err.message : 'Unable to add task.');
    } finally {
      setTaskSaving(false);
    }
  }

  async function handleToggleTask(taskId) {
    try {
      await tasksApi.toggle(taskId);
      await loadAppTasks();
    } catch (err) {
      setTaskError(err.message || 'Unable to update task.');
    }
  }

  async function handleDeleteTask(taskId) {
    try {
      await tasksApi.remove(taskId);
      await loadAppTasks();
    } catch (err) {
      setTaskError(err.message || 'Unable to delete task.');
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="app-detail-title">
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <div>
            <h2 id="app-detail-title">{application.company}</h2>
            <p style={{ margin: '0.2rem 0 0', color: 'var(--text-muted)' }}>{application.role}</p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close detail view"
          >
            ×
          </button>
        </div>

        <div className="modal-tabs" role="tablist" aria-label="Application sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            className={`pill-btn ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            Overview & Follow-up
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'prep'}
            className={`pill-btn ${activeTab === 'prep' ? 'active' : ''}`}
            onClick={() => setActiveTab('prep')}
          >
            Interview Prep
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tasks'}
            className={`pill-btn ${activeTab === 'tasks' ? 'active' : ''}`}
            onClick={() => setActiveTab('tasks')}
          >
            Tasks & Deadlines
          </button>
        </div>

        {activeTab === 'overview' && (
          <div className="form-stack">
            {downloadError && (
              <div className="alert alert-error" role="alert">
                <span>{downloadError}</span>
              </div>
            )}

            <div className="detail-grid">
              <div>
                <div className="detail-item-label">Status</div>
                <span className={`status-badge status-badge--${application.status}`}>
                  {application.status}
                </span>
              </div>

              <div>
                <div className="detail-item-label">Date Applied</div>
                <div>{formatDisplayDate(application.dateApplied)}</div>
              </div>

              <div>
                <div className="detail-item-label">Job Link</div>
                {application.jobLink ? (
                  <a href={application.jobLink} target="_blank" rel="noopener noreferrer">
                    {application.jobLink} ↗
                  </a>
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>No link saved</span>
                )}
              </div>

              <div>
                <div className="detail-item-label">Resume Used</div>
                {application.resume ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span className="tag-chip">
                      {application.resume.title} ({application.resume.versionTag})
                    </span>
                    {application.resume.resumeLink && (
                      <a
                        href={application.resume.resumeLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ fontSize: '0.82rem' }}
                      >
                        Open Link ↗
                      </a>
                    )}
                    {application.resume.fileName && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={downloadingResume}
                        onClick={handleDownloadResume}
                      >
                        {downloadingResume ? 'Downloading...' : 'Download'}
                      </button>
                    )}
                  </div>
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>No resume attached</span>
                )}
              </div>
            </div>

            <div className="prep-section" style={{ marginBottom: 0 }}>
              <div className="prep-item-header">
                <h4 style={{ margin: 0 }}>Follow-up Reminder</h4>
                {followUpState !== 'none' && (
                  <span className={`reminder-pill reminder-pill--${followUpState}`}>
                    {followUpState === 'overdue'
                      ? 'Overdue'
                      : followUpState === 'completed'
                      ? 'Completed'
                      : 'Upcoming'}{' '}
                    · {formatDisplayDate(application.followUpDate)}
                  </span>
                )}
              </div>

              {followUpState === 'none' ? (
                <p style={{ margin: '0.35rem 0 0', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                  No follow-up date set. Click Edit Application to schedule one.
                </p>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    marginTop: '0.5rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontSize: '0.9rem' }}>
                    {application.followUpNote || 'Follow up on application status'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ fontSize: '0.82rem', padding: '0.32rem 0.7rem' }}
                    onClick={() =>
                      onCompleteFollowUp(application._id, !application.followUpCompleted)
                    }
                  >
                    {application.followUpCompleted ? 'Reopen Reminder' : 'Mark Completed'}
                  </button>
                </div>
              )}
            </div>

            <div>
              <div className="detail-item-label">Notes</div>
              <div className="detail-notes">
                {application.notes ? application.notes : 'No notes added yet.'}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'prep' && (
          <form className="form-stack" onSubmit={handleSavePrep}>
            {prepError && (
              <div className="alert alert-error" role="alert">
                <span>{prepError}</span>
              </div>
            )}
            {prepMessage && (
              <div className="alert alert-success" role="status">
                <span>{prepMessage}</span>
              </div>
            )}

            <div className="form-field">
              <label htmlFor="prep-datetime">Next Interview Date & Time</label>
              <input
                id="prep-datetime"
                type="datetime-local"
                value={prep.interviewDateTime}
                onChange={(e) =>
                  setPrep((prev) => ({ ...prev, interviewDateTime: e.target.value }))
                }
              />
            </div>

            <div className="prep-section">
              <h4>
                Interview Rounds ({prep.rounds.length}/{MAX_INTERVIEW_ROUNDS})
              </h4>
              {prep.rounds.map((round, index) => (
                <div key={round._id || index} className="prep-item">
                  <div className="prep-item-header">
                    <strong>
                      {round.title} ({round.roundType})
                    </strong>
                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                      <select
                        aria-label={`Round ${index + 1} status`}
                        className="kanban-stage-select"
                        value={round.status}
                        onChange={(e) => {
                          const next = [...prep.rounds];
                          next[index] = { ...round, status: e.target.value };
                          setPrep((prev) => ({ ...prev, rounds: next }));
                        }}
                      >
                        {INTERVIEW_ROUND_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-ghost btn-ghost-danger"
                        onClick={() =>
                          setPrep((prev) => ({
                            ...prev,
                            rounds: prev.rounds.filter((_, i) => i !== index),
                          }))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  {round.dateTime && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {formatDisplayDateTime(round.dateTime)}
                    </div>
                  )}
                  <div className="form-field" style={{ marginTop: '0.25rem' }}>
                    <label
                      htmlFor={`round-notes-${index}`}
                      style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}
                    >
                      Round Notes
                    </label>
                    <textarea
                      id={`round-notes-${index}`}
                      rows={2}
                      maxLength={1000}
                      placeholder="Interviewer names, topics covered, round notes..."
                      value={round.notes || ''}
                      onChange={(e) => {
                        const next = [...prep.rounds];
                        next[index] = { ...round, notes: e.target.value };
                        setPrep((prev) => ({ ...prev, rounds: next }));
                      }}
                    />
                  </div>
                </div>
              ))}

              <div className="form-stack" style={{ gap: '0.45rem', marginTop: '0.5rem' }}>
                <div className="form-row">
                  <input
                    type="text"
                    placeholder="Round title (e.g. DSA & System Design)"
                    value={newRoundTitle}
                    onChange={(e) => setNewRoundTitle(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <select
                      aria-label="New round type"
                      value={newRoundType}
                      onChange={(e) => setNewRoundType(e.target.value)}
                    >
                      {INTERVIEW_ROUND_TYPES.map((rt) => (
                        <option key={rt} value={rt}>
                          {rt}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label="New round date and time"
                      type="datetime-local"
                      value={newRoundDateTime}
                      onChange={(e) => setNewRoundDateTime(e.target.value)}
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <input
                    type="text"
                    style={{ flex: 1 }}
                    placeholder="Round notes (optional)"
                    value={newRoundNotes}
                    onChange={(e) => setNewRoundNotes(e.target.value)}
                  />
                  <button type="button" className="btn btn-secondary" onClick={handleAddRound}>
                    Add Round
                  </button>
                </div>
              </div>
            </div>

            <div className="prep-section">
              <h4>
                Technical Questions ({prep.technicalQuestions.length}/{MAX_PREP_QUESTIONS})
              </h4>
              {prep.technicalQuestions.map((item, index) => (
                <div key={item._id || index} className="prep-item">
                  <div className="prep-item-header">
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <input
                        type="checkbox"
                        checked={item.practiced}
                        onChange={() => {
                          const next = [...prep.technicalQuestions];
                          next[index] = { ...item, practiced: !item.practiced };
                          setPrep((prev) => ({ ...prev, technicalQuestions: next }));
                        }}
                      />
                      <strong>{item.question}</strong>
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-ghost-danger"
                      onClick={() =>
                        setPrep((prev) => ({
                          ...prev,
                          technicalQuestions: prev.technicalQuestions.filter((_, i) => i !== index),
                        }))
                      }
                    >
                      Remove
                    </button>
                  </div>
                  {item.answer && (
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      {item.answer}
                    </div>
                  )}
                </div>
              ))}
              <div className="form-stack" style={{ gap: '0.45rem' }}>
                <input
                  type="text"
                  placeholder="Add technical question (e.g. Explain JWT vs Session auth)"
                  value={newTechQ}
                  onChange={(e) => setNewTechQ(e.target.value)}
                />
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <input
                    type="text"
                    style={{ flex: 1 }}
                    placeholder="Key talking points / solution notes"
                    value={newTechAns}
                    onChange={(e) => setNewTechAns(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() =>
                      handleAddQuestion('technicalQuestions', newTechQ, newTechAns, () => {
                        setNewTechQ('');
                        setNewTechAns('');
                      })
                    }
                  >
                    Add Tech Q
                  </button>
                </div>
              </div>
            </div>

            <div className="prep-section">
              <h4>
                HR & Behavioral Questions ({prep.hrQuestions.length}/{MAX_PREP_QUESTIONS})
              </h4>
              {prep.hrQuestions.map((item, index) => (
                <div key={item._id || index} className="prep-item">
                  <div className="prep-item-header">
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <input
                        type="checkbox"
                        checked={item.practiced}
                        onChange={() => {
                          const next = [...prep.hrQuestions];
                          next[index] = { ...item, practiced: !item.practiced };
                          setPrep((prev) => ({ ...prev, hrQuestions: next }));
                        }}
                      />
                      <strong>{item.question}</strong>
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-ghost-danger"
                      onClick={() =>
                        setPrep((prev) => ({
                          ...prev,
                          hrQuestions: prev.hrQuestions.filter((_, i) => i !== index),
                        }))
                      }
                    >
                      Remove
                    </button>
                  </div>
                  {item.answer && (
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      {item.answer}
                    </div>
                  )}
                </div>
              ))}
              <div className="form-stack" style={{ gap: '0.45rem' }}>
                <input
                  type="text"
                  placeholder="Add HR question (e.g. Why Frigga Cloud?)"
                  value={newHrQ}
                  onChange={(e) => setNewHrQ(e.target.value)}
                />
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <input
                    type="text"
                    style={{ flex: 1 }}
                    placeholder="STAR response outline / notes"
                    value={newHrAns}
                    onChange={(e) => setNewHrAns(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() =>
                      handleAddQuestion('hrQuestions', newHrQ, newHrAns, () => {
                        setNewHrQ('');
                        setNewHrAns('');
                      })
                    }
                  >
                    Add HR Q
                  </button>
                </div>
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="prep-feedback">Interview Feedback & Reflection Notes</label>
              <textarea
                id="prep-feedback"
                rows={3}
                value={prep.feedbackNotes}
                onChange={(e) =>
                  setPrep((prev) => ({ ...prev, feedbackNotes: e.target.value }))
                }
                placeholder="What went well, interviewer questions asked, areas to improve..."
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={prepSaving}>
                {prepSaving ? 'Saving Interview Prep...' : 'Save Interview Prep'}
              </button>
            </div>
          </form>
        )}

        {activeTab === 'tasks' && (
          <div className="form-stack">
            <form className="prep-section form-stack" onSubmit={handleAddTask}>
              <h4>Add Application Deadline or Task</h4>
              {taskError && (
                <div className="alert alert-error" role="alert">
                  <span>{taskError}</span>
                </div>
              )}
              <div className="form-row">
                <input
                  type="text"
                  placeholder="Task title (e.g. Coding Test on HackerRank)"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  disabled={taskSaving}
                />
                <select
                  value={taskCategory}
                  onChange={(e) => setTaskCategory(e.target.value)}
                  disabled={taskSaving}
                >
                  {TASK_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                <input
                  type="date"
                  value={taskDueDate}
                  onChange={(e) => setTaskDueDate(e.target.value)}
                  disabled={taskSaving}
                />
                <button type="submit" className="btn btn-primary" disabled={taskSaving}>
                  {taskSaving ? 'Adding...' : '+ Add Task'}
                </button>
              </div>
            </form>

            {tasksLoading ? (
              <div className="state-box">
                <div className="spinner" />
                <p>Loading application tasks...</p>
              </div>
            ) : tasks.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', textAlign: 'center' }}>
                No tasks for this application yet.
              </p>
            ) : (
              <div className="panel">
                {tasks.map((task) => {
                  const overdue = !task.completed && isOverdueDate(task.dueDate);
                  return (
                    <div
                      key={task._id}
                      className={`task-row ${task.completed ? 'task-row--completed' : ''}`}
                    >
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <input
                          type="checkbox"
                          checked={task.completed}
                          onChange={() => handleToggleTask(task._id)}
                        />
                        <div>
                          <div
                            style={{
                              fontWeight: 600,
                              textDecoration: task.completed ? 'line-through' : 'none',
                            }}
                          >
                            {task.title}
                          </div>
                          <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.2rem' }}>
                            <span className="tag-chip">{task.category}</span>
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
                        </div>
                      </label>
                      <button
                        type="button"
                        className="btn btn-ghost btn-ghost-danger"
                        onClick={() => handleDeleteTask(task._id)}
                      >
                        Delete
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-ghost btn-ghost-danger"
            onClick={() => onDelete(application)}
          >
            Delete
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onEdit(application)}>
            Edit Application
          </button>
        </div>
      </div>
    </div>
  );
}
