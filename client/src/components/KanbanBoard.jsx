import { useState } from 'react';
import {
  APPLICATION_STATUSES,
  formatDisplayDate,
  formatDisplayDateTime,
  getFollowUpState,
} from '../utils/applications.js';

export default function KanbanBoard({
  applications,
  onMoveStage,
  onViewApplication,
  movingId,
}) {
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);

  function handleDragStart(event, appId) {
    setDraggedId(appId);
    event.dataTransfer.setData('text/plain', appId);
    event.dataTransfer.effectAllowed = 'move';
  }

  function handleDragOver(event, stage) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOverStage !== stage) {
      setDragOverStage(stage);
    }
  }

  function handleDrop(event, targetStage) {
    event.preventDefault();
    const appId = event.dataTransfer.getData('text/plain') || draggedId;
    setDragOverStage(null);
    setDraggedId(null);
    if (!appId) return;
    const currentApp = applications.find((item) => item._id === appId);
    if (currentApp && currentApp.status !== targetStage) {
      onMoveStage(appId, targetStage);
    }
  }

  return (
    <section aria-label="Kanban application board">
      <div className="kanban-board">
        {APPLICATION_STATUSES.map((stage) => {
          const columnApps = applications.filter((item) => item.status === stage);
          const isOver = dragOverStage === stage;

          return (
            <div
              key={stage}
              className={`kanban-column ${isOver ? 'drag-over' : ''}`}
              onDragOver={(e) => handleDragOver(e, stage)}
              onDragLeave={() => setDragOverStage(null)}
              onDrop={(e) => handleDrop(e, stage)}
              data-testid={`kanban-column-${stage}`}
            >
              <div className="kanban-column-header">
                <span className={`status-badge status-badge--${stage}`}>{stage}</span>
                <span className="kanban-count">{columnApps.length}</span>
              </div>

              {columnApps.length === 0 ? (
                <div
                  style={{
                    color: 'var(--text-muted)',
                    fontSize: '0.82rem',
                    textAlign: 'center',
                    padding: '1.5rem 0.5rem',
                  }}
                >
                  Drop applications here
                </div>
              ) : (
                columnApps.map((app) => {
                  const followUpState = getFollowUpState(app);
                  const isMoving = movingId === app._id;

                  return (
                    <article
                      key={app._id}
                      className="kanban-card"
                      draggable={!isMoving}
                      onDragStart={(e) => handleDragStart(e, app._id)}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setDragOverStage(null);
                      }}
                    >
                      <div className="kanban-card-title">{app.company}</div>
                      <div className="kanban-card-role">{app.role}</div>

                      <div className="kanban-card-meta">
                        <span>Applied {formatDisplayDate(app.dateApplied)}</span>
                        {app.resume && (
                          <span className="tag-chip tag-chip-neutral">
                            {app.resume.versionTag}
                          </span>
                        )}
                      </div>

                      {followUpState === 'overdue' && (
                        <span className="reminder-pill reminder-pill--overdue">
                          Follow-up overdue ({formatDisplayDate(app.followUpDate)})
                        </span>
                      )}
                      {followUpState === 'upcoming' && (
                        <span className="reminder-pill reminder-pill--upcoming">
                          Follow-up {formatDisplayDate(app.followUpDate)}
                        </span>
                      )}

                      {app.interviewPrep?.interviewDateTime && (
                        <div style={{ fontSize: '0.76rem', color: 'var(--interview-text)' }}>
                          Interview: {formatDisplayDateTime(app.interviewPrep.interviewDateTime)}
                        </div>
                      )}

                      <div className="kanban-card-actions">
                        <select
                          aria-label={`Move ${app.company} ${app.role} stage`}
                          className="kanban-stage-select"
                          value={app.status}
                          disabled={isMoving}
                          onChange={(e) => onMoveStage(app._id, e.target.value)}
                        >
                          {APPLICATION_STATUSES.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => onViewApplication(app)}
                        >
                          Open
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
