import { useEffect, useState } from 'react';
import {
  APPLICATION_STATUSES,
  toInputDateValue,
  validateApplicationForm,
} from '../utils/applications.js';

function getInitialValues(initialData) {
  return {
    company: initialData?.company || '',
    role: initialData?.role || '',
    status: initialData?.status || 'Applied',
    dateApplied: toInputDateValue(initialData?.dateApplied, true),
    jobLink: initialData?.jobLink || '',
    notes: initialData?.notes || '',
    followUpDate: toInputDateValue(initialData?.followUpDate, false),
    followUpNote: initialData?.followUpNote || '',
    resume: initialData?.resume?._id || initialData?.resume || '',
  };
}

export default function ApplicationFormModal({
  isOpen,
  initialData,
  resumes = [],
  submitting,
  serverError,
  serverFieldErrors,
  onClose,
  onSubmit,
}) {
  const [values, setValues] = useState(() => getInitialValues(initialData));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (isOpen) {
      setValues(getInitialValues(initialData));
      setErrors({});
    }
  }, [isOpen, initialData]);

  useEffect(() => {
    if (serverFieldErrors) {
      setErrors((prev) => ({ ...prev, ...serverFieldErrors }));
    }
  }, [serverFieldErrors]);

  if (!isOpen) return null;

  const isEditing = Boolean(initialData?._id);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    const validationErrors = validateApplicationForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    onSubmit({
      company: values.company.trim(),
      role: values.role.trim(),
      status: values.status,
      dateApplied: values.dateApplied,
      jobLink: values.jobLink.trim(),
      notes: values.notes.trim(),
      followUpDate: values.followUpDate || null,
      followUpNote: values.followUpNote.trim(),
      resume: values.resume || null,
    });
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="app-form-title">
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="app-form-title">{isEditing ? 'Edit Application' : 'Add Job Application'}</h2>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close modal"
          >
            ×
          </button>
        </div>

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          {serverError && (
            <div className="alert alert-error" role="alert">
              <span>{serverError}</span>
            </div>
          )}

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="app-company">Company *</label>
              <input
                id="app-company"
                name="company"
                type="text"
                value={values.company}
                onChange={handleChange}
                className={errors.company ? 'input-error' : ''}
                placeholder="e.g. Frigga Cloud"
                maxLength={120}
                disabled={submitting}
              />
              {errors.company && <span className="field-error">{errors.company}</span>}
            </div>

            <div className="form-field">
              <label htmlFor="app-role">Role *</label>
              <input
                id="app-role"
                name="role"
                type="text"
                value={values.role}
                onChange={handleChange}
                className={errors.role ? 'input-error' : ''}
                placeholder="e.g. Software Developer Intern"
                maxLength={120}
                disabled={submitting}
              />
              {errors.role && <span className="field-error">{errors.role}</span>}
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="app-status">Status *</label>
              <select
                id="app-status"
                name="status"
                value={values.status}
                onChange={handleChange}
                className={errors.status ? 'input-error' : ''}
                disabled={submitting}
              >
                {APPLICATION_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
              {errors.status && <span className="field-error">{errors.status}</span>}
            </div>

            <div className="form-field">
              <label htmlFor="app-date">Date Applied *</label>
              <input
                id="app-date"
                name="dateApplied"
                type="date"
                value={values.dateApplied}
                onChange={handleChange}
                className={errors.dateApplied ? 'input-error' : ''}
                disabled={submitting}
              />
              {errors.dateApplied && <span className="field-error">{errors.dateApplied}</span>}
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="app-followup-date">Follow-up Date (optional)</label>
              <input
                id="app-followup-date"
                name="followUpDate"
                type="date"
                value={values.followUpDate}
                onChange={handleChange}
                className={errors.followUpDate ? 'input-error' : ''}
                disabled={submitting}
              />
              {errors.followUpDate && <span className="field-error">{errors.followUpDate}</span>}
            </div>

            <div className="form-field">
              <label htmlFor="app-resume">Resume Version (optional)</label>
              <select
                id="app-resume"
                name="resume"
                value={values.resume}
                onChange={handleChange}
                disabled={submitting}
              >
                <option value="">No resume attached</option>
                {resumes.map((resume) => (
                  <option key={resume._id} value={resume._id}>
                    {resume.title} ({resume.versionTag})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="app-followup-note">Follow-up Reminder Note (optional)</label>
            <input
              id="app-followup-note"
              name="followUpNote"
              type="text"
              value={values.followUpNote}
              onChange={handleChange}
              className={errors.followUpNote ? 'input-error' : ''}
              placeholder="e.g. Send polite follow-up email to recruiter"
              maxLength={300}
              disabled={submitting}
            />
            {errors.followUpNote && <span className="field-error">{errors.followUpNote}</span>}
          </div>

          <div className="form-field">
            <label htmlFor="app-link">Job Link (optional)</label>
            <input
              id="app-link"
              name="jobLink"
              type="url"
              value={values.jobLink}
              onChange={handleChange}
              className={errors.jobLink ? 'input-error' : ''}
              placeholder="https://company.com/careers/job-id"
              maxLength={500}
              disabled={submitting}
            />
            {errors.jobLink && <span className="field-error">{errors.jobLink}</span>}
          </div>

          <div className="form-field">
            <label htmlFor="app-notes">Notes (optional)</label>
            <textarea
              id="app-notes"
              name="notes"
              rows={3}
              value={values.notes}
              onChange={handleChange}
              className={errors.notes ? 'input-error' : ''}
              placeholder="Recruiter contact, referral info, key role details..."
              maxLength={2000}
              disabled={submitting}
            />
            {errors.notes && <span className="field-error">{errors.notes}</span>}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="spinner spinner-sm" aria-hidden="true" />
                  {isEditing ? 'Saving Changes...' : 'Adding Application...'}
                </>
              ) : isEditing ? (
                'Save Changes'
              ) : (
                'Add Application'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
