import { useState } from 'react';
import { formatDisplayDate, getFollowUpState } from '../utils/applications.js';

export default function FollowUpPanel({
  applications,
  followUpFilter,
  onChangeFollowUpFilter,
  onCompleteToggle,
  onViewApplication,
  updatingId,
}) {
  const [viewMode, setViewMode] = useState('pending'); // 'pending' | 'completed'

  const pendingReminders = applications
    .filter((app) => Boolean(app.followUpDate) && !app.followUpCompleted)
    .sort((a, b) => new Date(a.followUpDate) - new Date(b.followUpDate));

  const completedReminders = applications
    .filter((app) => Boolean(app.followUpDate) && Boolean(app.followUpCompleted))
    .sort((a, b) => new Date(b.followUpDate) - new Date(a.followUpDate));

  const overdueCount = pendingReminders.filter((app) => getFollowUpState(app) === 'overdue').length;
  const upcomingCount = pendingReminders.filter((app) => getFollowUpState(app) === 'upcoming').length;
  const completedCount = completedReminders.length;

  const hasAnyReminders = pendingReminders.length > 0 || completedReminders.length > 0;
  if (!hasAnyReminders && !followUpFilter) {
    return null;
  }

  const visibleList = viewMode === 'completed' ? completedReminders : pendingReminders;

  return (
    <section className="followup-panel" aria-label="Follow-up reminders">
      <div className="followup-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <h2>Follow-Up Reminders</h2>
          {overdueCount > 0 && (
            <span className="reminder-pill reminder-pill--overdue">
              {overdueCount} Overdue
            </span>
          )}
          {upcomingCount > 0 && (
            <span className="reminder-pill reminder-pill--upcoming">
              {upcomingCount} Upcoming
            </span>
          )}
          {completedCount > 0 && (
            <span className="reminder-pill reminder-pill--completed">
              {completedCount} Completed
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          {completedCount > 0 && (
            <button
              type="button"
              className={`pill-btn ${viewMode === 'completed' ? 'active' : ''}`}
              onClick={() =>
                setViewMode((prev) => (prev === 'completed' ? 'pending' : 'completed'))
              }
            >
              {viewMode === 'completed'
                ? `Show Pending (${pendingReminders.length})`
                : `Show Completed (${completedCount})`}
            </button>
          )}

          {(overdueCount > 0 || followUpFilter === 'overdue') && (
            <button
              type="button"
              className={`pill-btn ${followUpFilter === 'overdue' ? 'active' : ''}`}
              onClick={() =>
                onChangeFollowUpFilter(followUpFilter === 'overdue' ? '' : 'overdue')
              }
            >
              {followUpFilter === 'overdue' ? 'Show All Applications' : 'Filter Overdue Only'}
            </button>
          )}

          {(upcomingCount > 0 || followUpFilter === 'upcoming') && (
            <button
              type="button"
              className={`pill-btn ${followUpFilter === 'upcoming' ? 'active' : ''}`}
              onClick={() =>
                onChangeFollowUpFilter(followUpFilter === 'upcoming' ? '' : 'upcoming')
              }
            >
              {followUpFilter === 'upcoming' ? 'Show All Applications' : 'Filter Upcoming Only'}
            </button>
          )}
        </div>
      </div>

      {visibleList.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          {viewMode === 'completed'
            ? 'No completed follow-up reminders yet.'
            : 'No pending follow-up reminders right now.'}
        </p>
      ) : (
        <div className="followup-list">
          {visibleList.slice(0, 6).map((app) => {
            const state = getFollowUpState(app);
            const isOverdue = state === 'overdue';
            const isCompleted = state === 'completed';
            const isBusy = updatingId === app._id;

            return (
              <div
                key={app._id}
                className={`followup-card ${isOverdue ? 'followup-card--overdue' : ''}`}
              >
                <div className="followup-card-top">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{app.company}</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{app.role}</div>
                  </div>
                  <span
                    className={`reminder-pill ${
                      isCompleted
                        ? 'reminder-pill--completed'
                        : isOverdue
                        ? 'reminder-pill--overdue'
                        : 'reminder-pill--upcoming'
                    }`}
                  >
                    {isCompleted ? 'Completed' : isOverdue ? 'Overdue' : 'Upcoming'} ·{' '}
                    {formatDisplayDate(app.followUpDate)}
                  </span>
                </div>

                {app.followUpNote && (
                  <div style={{ fontSize: '0.82rem', color: 'var(--text)' }}>{app.followUpNote}</div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => onViewApplication(app)}
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '0.28rem 0.65rem', fontSize: '0.8rem' }}
                    disabled={isBusy}
                    onClick={() => onCompleteToggle(app._id, !isCompleted)}
                  >
                    {isBusy
                      ? 'Saving...'
                      : isCompleted
                      ? 'Reopen Reminder'
                      : 'Mark Completed'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
