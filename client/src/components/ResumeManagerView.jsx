import { useState } from 'react';
import { ApiError, resumesApi } from '../api/client.js';
import { isValidHttpUrl } from '../utils/applications.js';

function formatBytesToMb(bytes) {
  const mb = (bytes || 0) / (1024 * 1024);
  return mb < 0.1 && bytes > 0 ? `${Math.round(bytes / 1024)} KB` : `${mb.toFixed(1)} MB`;
}

export default function ResumeManagerView({
  resumes,
  storage,
  loading,
  error,
  onRefresh,
}) {
  const [editingResume, setEditingResume] = useState(null);

  const [title, setTitle] = useState('');
  const [versionTag, setVersionTag] = useState('v1');
  const [resumeLink, setResumeLink] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileInputKey, setFileInputKey] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [deletingId, setDeletingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  function resetForm() {
    setEditingResume(null);
    setTitle('');
    setVersionTag('v1');
    setResumeLink('');
    setNotes('');
    setSelectedFile(null);
    setFileInputKey((k) => k + 1);
    setFieldErrors({});
    setFormError('');
  }

  function startEditing(resume) {
    setEditingResume(resume);
    setTitle(resume.title || '');
    setVersionTag(resume.versionTag || 'v1');
    setResumeLink(resume.resumeLink || '');
    setNotes(resume.notes || '');
    setSelectedFile(null);
    setFileInputKey((k) => k + 1);
    setFieldErrors({});
    setFormError('');
    setActionSuccess('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    setActionSuccess('');
    const errors = {};

    if (!title.trim()) {
      errors.title = 'Resume title is required';
    }
    if (resumeLink.trim() && !isValidHttpUrl(resumeLink.trim())) {
      errors.resumeLink = 'Resume link must start with http:// or https://';
    }
    const hasExistingFile = Boolean(editingResume?.storedFileName);
    if (!selectedFile && !hasExistingFile && !resumeLink.trim()) {
      errors.resumeLink = 'Upload a resume file or provide a valid resume URL';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('versionTag', versionTag.trim() || 'v1');
      formData.append('resumeLink', resumeLink.trim());
      formData.append('notes', notes.trim());
      if (selectedFile) {
        formData.append('file', selectedFile);
      }

      if (editingResume?._id) {
        await resumesApi.update(editingResume._id, formData);
        setActionSuccess(`Updated resume "${title.trim()}".`);
      } else {
        await resumesApi.create(formData);
        setActionSuccess(`Saved resume "${title.trim()}".`);
      }

      resetForm();
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        if (err.errors) setFieldErrors(err.errors);
      } else {
        setFormError('Failed to save resume.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(resumeId) {
    setDeletingId(resumeId);
    setFormError('');
    setActionSuccess('');
    try {
      await resumesApi.remove(resumeId);
      if (editingResume?._id === resumeId) {
        resetForm();
      }
      setActionSuccess('Resume deleted.');
      await onRefresh();
    } catch (err) {
      setFormError(err.message || 'Unable to delete resume.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleDownload(resume) {
    setDownloadingId(resume._id);
    setFormError('');
    try {
      await resumesApi.download(resume._id, resume.fileName || `${resume.title}.pdf`);
    } catch (err) {
      setFormError(err.message || 'Unable to download resume file.');
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <section aria-label="Resume management" className="form-stack">
      <div className="analytics-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
            marginBottom: '0.85rem',
          }}
        >
          <h3 style={{ margin: 0 }}>
            {editingResume
              ? `Edit Resume: ${editingResume.title}`
              : 'Upload or Link Resume Version'}
          </h3>
          {storage && (
            <span className="tag-chip tag-chip-neutral" data-testid="resume-storage-usage">
              Storage used: {formatBytesToMb(storage.usedBytes)} /{' '}
              {formatBytesToMb(storage.quotaBytes)}
            </span>
          )}
        </div>

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div className="alert alert-error" role="alert">
              <span>{formError}</span>
            </div>
          )}
          {actionSuccess && (
            <div className="alert alert-success" role="status">
              <span>{actionSuccess}</span>
            </div>
          )}

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="resume-title">Resume Title *</label>
              <input
                id="resume-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (fieldErrors.title) setFieldErrors((p) => ({ ...p, title: '' }));
                }}
                className={fieldErrors.title ? 'input-error' : ''}
                placeholder="e.g. Full Stack MERN Resume"
                disabled={submitting}
              />
              {fieldErrors.title && <span className="field-error">{fieldErrors.title}</span>}
            </div>

            <div className="form-field">
              <label htmlFor="resume-version">Version Tag</label>
              <input
                id="resume-version"
                type="text"
                value={versionTag}
                onChange={(e) => setVersionTag(e.target.value)}
                placeholder="e.g. v2-backend"
                disabled={submitting}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="resume-file">
                {editingResume?.fileName
                  ? `Replace File (current: ${editingResume.fileName})`
                  : 'Upload File (PDF, DOC, DOCX, TXT — max 5 MB)'}
              </label>
              <input
                key={fileInputKey}
                id="resume-file"
                type="file"
                accept=".pdf,.doc,.docx,.txt"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                disabled={submitting}
              />
            </div>

            <div className="form-field">
              <label htmlFor="resume-link">External Resume URL (optional)</label>
              <input
                id="resume-link"
                type="url"
                value={resumeLink}
                onChange={(e) => {
                  setResumeLink(e.target.value);
                  if (fieldErrors.resumeLink) setFieldErrors((p) => ({ ...p, resumeLink: '' }));
                }}
                className={fieldErrors.resumeLink ? 'input-error' : ''}
                placeholder="https://drive.google.com/..."
                disabled={submitting}
              />
              {fieldErrors.resumeLink && (
                <span className="field-error">{fieldErrors.resumeLink}</span>
              )}
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="resume-notes">Target Role / Notes (optional)</label>
            <input
              id="resume-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Tailored for Node.js & React internships"
              disabled={submitting}
            />
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting
                ? 'Saving Resume...'
                : editingResume
                ? 'Save Changes'
                : 'Save Resume Version'}
            </button>
            {editingResume && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={resetForm}
                disabled={submitting}
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </div>

      {loading ? (
        <div className="panel state-box">
          <div className="spinner" />
          <p>Loading your resumes...</p>
        </div>
      ) : error ? (
        <div className="panel state-box" role="alert">
          <p>{error}</p>
        </div>
      ) : resumes.length === 0 ? (
        <div className="panel state-box">
          <h3>No resumes saved yet</h3>
          <p>Upload a PDF/DOCX or save a Google Drive link above, then attach it to applications.</p>
        </div>
      ) : (
        <div className="cards-grid">
          {resumes.map((resume) => (
            <article key={resume._id} className="analytics-card form-stack">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                <div>
                  <h3 style={{ margin: 0 }}>{resume.title}</h3>
                  <span className="tag-chip">{resume.versionTag}</span>
                </div>
                <div style={{ display: 'flex', gap: '0.25rem' }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => startEditing(resume)}
                    aria-label={`Edit ${resume.title}`}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-ghost-danger"
                    disabled={deletingId === resume._id}
                    onClick={() => handleDelete(resume._id)}
                    aria-label={`Delete ${resume.title}`}
                  >
                    {deletingId === resume._id ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>

              {resume.notes && (
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                  {resume.notes}
                </p>
              )}

              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                {resume.storedFileName && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ fontSize: '0.82rem', padding: '0.35rem 0.75rem' }}
                    disabled={downloadingId === resume._id}
                    onClick={() => handleDownload(resume)}
                  >
                    {downloadingId === resume._id
                      ? 'Downloading...'
                      : `Download ${resume.fileName || 'File'}`}
                  </button>
                )}
                {resume.resumeLink && (
                  <a
                    href={resume.resumeLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary"
                    style={{ fontSize: '0.82rem', padding: '0.35rem 0.75rem' }}
                  >
                    Open Resume Link ↗
                  </a>
                )}
              </div>

              <div>
                <div className="detail-item-label">
                  Used for Companies ({resume.usedBy?.length || 0})
                </div>
                {resume.usedBy?.length > 0 ? (
                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    {resume.usedBy.map((app) => (
                      <span key={app._id} className="tag-chip tag-chip-neutral">
                        {app.company} — {app.role} ({app.status})
                      </span>
                    ))}
                  </div>
                ) : (
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Not linked to any application yet
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
