export default function DeleteConfirmModal({
  application,
  deleting,
  error,
  onCancel,
  onConfirm,
}) {
  if (!application) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="delete-modal-title">
      <div className="modal-card modal-card-sm">
        <div className="modal-header">
          <h2 id="delete-modal-title">Delete Application</h2>
          <button
            type="button"
            className="modal-close"
            onClick={onCancel}
            disabled={deleting}
            aria-label="Close confirmation"
          >
            ×
          </button>
        </div>

        {error && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: '1rem' }}>
            <span>{error}</span>
          </div>
        )}

        <p style={{ marginTop: 0 }}>
          Are you sure you want to delete your application for{' '}
          <strong>{application.role}</strong> at <strong>{application.company}</strong>? This action
          cannot be undone.
        </p>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={deleting}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => onConfirm(application._id)}
            disabled={deleting}
          >
            {deleting ? 'Deleting...' : 'Delete Application'}
          </button>
        </div>
      </div>
    </div>
  );
}
