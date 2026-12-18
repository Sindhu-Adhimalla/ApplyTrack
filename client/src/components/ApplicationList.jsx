import { formatDisplayDate, getFollowUpState } from '../utils/applications.js';

export default function ApplicationList({
  applications,
  loading,
  error,
  hasActiveFilters,
  onRetry,
  onClearFilters,
  onAddNew,
  onView,
  onEdit,
  onDelete,
  onCompleteFollowUp,
  updatingFollowUpId,
}) {
  if (loading) {
    return (
      <div className="panel state-box" role="status" aria-live="polite">
        <div className="spinner" />
        <p>Loading your job applications...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel state-box" role="alert">
        <h3>Unable to load applications</h3>
        <p>{error}</p>
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          Try Again
        </button>
      </div>
    );
  }

  if (applications.length === 0) {
    return (
      <div className="panel state-box">
        {hasActiveFilters ? (
          <>
            <h3>No matching applications</h3>
            <p>Try adjusting your search keywords or status filter.</p>
            <button type="button" className="btn btn-secondary" onClick={onClearFilters}>
              Clear Filters
            </button>
          </>
        ) : (
          <>
            <h3>No job applications yet</h3>
            <p>Start tracking your job search by adding your first application.</p>
            <button type="button" className="btn btn-primary" onClick={onAddNew}>
              + Add Your First Application
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="panel">
      <div className="table-wrapper">
        <table className="app-table">
          <thead>
            <tr>
              <th>Company</th>
              <th>Role</th>
              <th>Status</th>
              <th>Date Applied</th>
              <th>Follow-up</th>
              <th>Resume</th>
              <th>Job Link</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {applications.map((app) => {
              const followUpState = getFollowUpState(app);
              return (
                <tr key={app._id}>
                  <td className="company-cell">
                    <div>{app.company}</div>
                    {app.notes && (
                      <div className="notes-preview" title={app.notes}>
                        {app.notes}
                      </div>
                    )}
                  </td>
                  <td className="role-cell">{app.role}</td>
                  <td>
                    <span className={`status-badge status-badge--${app.status}`}>{app.status}</span>
                  </td>
                  <td>{formatDisplayDate(app.dateApplied)}</td>
                  <td>
                    {followUpState === 'none' ? (
                      <span style={{ color: 'var(--text-muted)' }}>—</span>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <span className={`reminder-pill reminder-pill--${followUpState}`}>
                          {followUpState === 'overdue'
                            ? 'Overdue'
                            : followUpState === 'completed'
                            ? 'Done'
                            : 'Due'}{' '}
                          · {formatDisplayDate(app.followUpDate)}
                        </span>
                        {followUpState !== 'completed' ? (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: '0.1rem 0.3rem', justifyContent: 'flex-start' }}
                            disabled={updatingFollowUpId === app._id}
                            onClick={() => onCompleteFollowUp(app._id, true)}
                          >
                            ✓ Mark Done
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: '0.1rem 0.3rem', justifyContent: 'flex-start' }}
                            disabled={updatingFollowUpId === app._id}
                            onClick={() => onCompleteFollowUp(app._id, false)}
                          >
                            ↺ Reopen
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                  <td>
                    {app.resume ? (
                      <span className="tag-chip tag-chip-neutral">
                        {app.resume.title} ({app.resume.versionTag})
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>—</span>
                    )}
                  </td>
                  <td>
                    {app.jobLink ? (
                      <a href={app.jobLink} target="_blank" rel="noopener noreferrer">
                        View Posting ↗
                      </a>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>—</span>
                    )}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => onView(app)}
                        aria-label={`View ${app.company} ${app.role}`}
                      >
                        View
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => onEdit(app)}
                        aria-label={`Edit ${app.company} ${app.role}`}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-ghost-danger"
                        onClick={() => onDelete(app)}
                        aria-label={`Delete ${app.company} ${app.role}`}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
