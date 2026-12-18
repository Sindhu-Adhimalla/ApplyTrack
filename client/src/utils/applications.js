export const APPLICATION_STATUSES = ['Applied', 'Assessment', 'Interview', 'Offer', 'Rejected'];

export const STATUS_OPTIONS = ['All', ...APPLICATION_STATUSES];

export const TASK_CATEGORIES = [
  'Online Assessment',
  'Coding Test',
  'Document Submission',
  'Preparation',
  'Other',
];

export const INTERVIEW_ROUND_TYPES = [
  'Phone Screen',
  'Technical',
  'System Design',
  'HR',
  'Final',
  'Other',
];

export const INTERVIEW_ROUND_STATUSES = ['Scheduled', 'Completed', 'Cancelled'];

export function formatDisplayDate(dateString) {
  if (!dateString) return '—';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDisplayDateTime(dateString) {
  if (!dateString) return '—';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function toInputDateValue(dateString, fallbackToday = true) {
  if (!dateString) {
    return fallbackToday ? new Date().toISOString().slice(0, 10) : '';
  }
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) {
    return fallbackToday ? new Date().toISOString().slice(0, 10) : '';
  }
  return date.toISOString().slice(0, 10);
}

export function toInputDateTimeValue(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function isOverdueDate(dateString) {
  if (!dateString) return false;
  const target = new Date(dateString);
  if (Number.isNaN(target.getTime())) return false;
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);
  return target < startOfToday;
}

export function getFollowUpState(application) {
  if (!application?.followUpDate) return 'none';
  if (application.followUpCompleted) return 'completed';
  return isOverdueDate(application.followUpDate) ? 'overdue' : 'upcoming';
}

export function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidDateInput(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970 || year > 2100) return false;
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() + 1 === month &&
    parsed.getUTCDate() === day
  );
}

export function validateApplicationForm(values) {
  const errors = {};
  const company = (values.company || '').trim();
  const role = (values.role || '').trim();
  const status = values.status || 'Applied';
  const dateApplied = (values.dateApplied || '').trim();
  const followUpDate = (values.followUpDate || '').trim();
  const jobLink = (values.jobLink || '').trim();
  const notes = (values.notes || '').trim();
  const followUpNote = (values.followUpNote || '').trim();

  if (!company) {
    errors.company = 'Company name is required';
  } else if (company.length > 120) {
    errors.company = 'Company name cannot exceed 120 characters';
  }

  if (!role) {
    errors.role = 'Job role is required';
  } else if (role.length > 120) {
    errors.role = 'Job role cannot exceed 120 characters';
  }

  if (!APPLICATION_STATUSES.includes(status)) {
    errors.status = 'Please choose a valid status';
  }

  if (!dateApplied) {
    errors.dateApplied = 'Date applied is required';
  } else if (!isValidDateInput(dateApplied)) {
    errors.dateApplied = 'Please enter a valid date';
  }

  if (followUpDate && !isValidDateInput(followUpDate)) {
    errors.followUpDate = 'Please enter a valid follow-up date';
  }

  if (jobLink && !isValidHttpUrl(jobLink)) {
    errors.jobLink = 'Job link must start with http:// or https://';
  } else if (jobLink.length > 500) {
    errors.jobLink = 'Job link cannot exceed 500 characters';
  }

  if (notes.length > 2000) {
    errors.notes = 'Notes cannot exceed 2000 characters';
  }

  if (followUpNote.length > 300) {
    errors.followUpNote = 'Follow-up note cannot exceed 300 characters';
  }

  return errors;
}
