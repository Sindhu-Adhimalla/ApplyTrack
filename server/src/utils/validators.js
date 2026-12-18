import mongoose from 'mongoose';
import {
  APPLICATION_STATUSES,
  INTERVIEW_ROUND_STATUSES,
  INTERVIEW_ROUND_TYPES,
} from '../models/Application.js';
import { TASK_CATEGORIES } from '../models/Task.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export const MAX_INTERVIEW_ROUNDS = 20;
export const MAX_PREP_QUESTIONS = 50;
export const MAX_ROUND_TITLE_LENGTH = 120;
export const MAX_ROUND_NOTES_LENGTH = 1000;
export const MAX_QUESTION_LENGTH = 500;
export const MAX_ANSWER_LENGTH = 2000;
export const MAX_FEEDBACK_NOTES_LENGTH = 3000;

export function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Parse a date string or Date instance strictly, rejecting booleans, arrays,
 * objects, invalid calendar rollovers (e.g. 2026-02-31), and unreasonable years.
 * @param {unknown} value
 * @returns {Date | null}
 */
export function parseStrictDate(value) {
  let candidate = null;
  if (value instanceof Date) {
    candidate = new Date(value.getTime());
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;

    const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
    if (dateOnlyMatch) {
      const year = Number(dateOnlyMatch[1]);
      const month = Number(dateOnlyMatch[2]);
      const day = Number(dateOnlyMatch[3]);
      const check = new Date(Date.UTC(year, month - 1, day));
      if (
        check.getUTCFullYear() !== year ||
        check.getUTCMonth() + 1 !== month ||
        check.getUTCDate() !== day
      ) {
        return null;
      }
      candidate = check;
    } else {
      const parsed = new Date(trimmed);
      if (Number.isNaN(parsed.getTime())) return null;
      candidate = parsed;
    }
  } else {
    return null;
  }

  if (Number.isNaN(candidate.getTime())) return null;
  const year = candidate.getUTCFullYear();
  if (year < 1970 || year > 2100) return null;
  return candidate;
}

export function validateRegisterInput(payload = {}) {
  const errors = {};
  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: { form: 'Invalid registration payload' },
      data: { name: '', email: '', password: '' },
    };
  }

  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';

  if (payload.name !== undefined && typeof payload.name !== 'string') {
    errors.name = 'Full name must be text';
  } else if (!name) {
    errors.name = 'Full name is required';
  } else if (name.length < 2) {
    errors.name = 'Name must be at least 2 characters';
  } else if (name.length > 80) {
    errors.name = 'Name cannot exceed 80 characters';
  }

  if (payload.email !== undefined && typeof payload.email !== 'string') {
    errors.email = 'Email address must be text';
  } else if (!email) {
    errors.email = 'Email address is required';
  } else if (email.length > 160 || !EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address';
  }

  if (payload.password !== undefined && typeof payload.password !== 'string') {
    errors.password = 'Password must be text';
  } else if (!password) {
    errors.password = 'Password is required';
  } else if (password.length < 6) {
    errors.password = 'Password must be at least 6 characters';
  } else if (password.length > 128) {
    errors.password = 'Password cannot exceed 128 characters';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: { name, email, password },
  };
}

export function validateLoginInput(payload = {}) {
  const errors = {};
  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: { form: 'Invalid login payload' },
      data: { email: '', password: '' },
    };
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';

  if (payload.email !== undefined && typeof payload.email !== 'string') {
    errors.email = 'Email address must be text';
  } else if (!email) {
    errors.email = 'Email address is required';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address';
  }

  if (payload.password !== undefined && typeof payload.password !== 'string') {
    errors.password = 'Password must be text';
  } else if (!password) {
    errors.password = 'Password is required';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: { email, password },
  };
}

export function validateApplicationInput(payload = {}, { isUpdate = false } = {}) {
  const errors = {};
  const data = {};

  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: { form: 'Request body must be a JSON object' },
      data,
    };
  }

  if (!isUpdate || payload.company !== undefined) {
    if (payload.company !== undefined && typeof payload.company !== 'string') {
      errors.company = 'Company name must be text';
    } else {
      const company = typeof payload.company === 'string' ? payload.company.trim() : '';
      if (!company) {
        errors.company = 'Company name is required';
      } else if (company.length > 120) {
        errors.company = 'Company name cannot exceed 120 characters';
      } else {
        data.company = company;
      }
    }
  }

  if (!isUpdate || payload.role !== undefined) {
    if (payload.role !== undefined && typeof payload.role !== 'string') {
      errors.role = 'Job role must be text';
    } else {
      const role = typeof payload.role === 'string' ? payload.role.trim() : '';
      if (!role) {
        errors.role = 'Job role is required';
      } else if (role.length > 120) {
        errors.role = 'Job role cannot exceed 120 characters';
      } else {
        data.role = role;
      }
    }
  }

  if (!isUpdate || payload.status !== undefined) {
    const status = payload.status === undefined && !isUpdate ? 'Applied' : payload.status;
    if (typeof status !== 'string' || !APPLICATION_STATUSES.includes(status)) {
      errors.status = `Status must be one of: ${APPLICATION_STATUSES.join(', ')}`;
    } else {
      data.status = status;
    }
  }

  if (!isUpdate || payload.dateApplied !== undefined) {
    if (payload.dateApplied === undefined || payload.dateApplied === '') {
      if (!isUpdate) {
        data.dateApplied = new Date();
      } else {
        errors.dateApplied = 'Date applied is required';
      }
    } else {
      const parsedDate = parseStrictDate(payload.dateApplied);
      if (!parsedDate) {
        errors.dateApplied = 'Please provide a valid date';
      } else {
        data.dateApplied = parsedDate;
      }
    }
  }

  if (payload.jobLink !== undefined) {
    if (payload.jobLink !== null && typeof payload.jobLink !== 'string') {
      errors.jobLink = 'Job link must be a valid URL string';
    } else {
      const jobLink = typeof payload.jobLink === 'string' ? payload.jobLink.trim() : '';
      if (jobLink.length > 500) {
        errors.jobLink = 'Job link cannot exceed 500 characters';
      } else if (jobLink && !isValidHttpUrl(jobLink)) {
        errors.jobLink = 'Job link must start with http:// or https://';
      } else {
        data.jobLink = jobLink;
      }
    }
  } else if (!isUpdate) {
    data.jobLink = '';
  }

  if (payload.notes !== undefined) {
    if (payload.notes !== null && typeof payload.notes !== 'string') {
      errors.notes = 'Notes must be text';
    } else {
      const notes = typeof payload.notes === 'string' ? payload.notes.trim() : '';
      if (notes.length > 2000) {
        errors.notes = 'Notes cannot exceed 2000 characters';
      } else {
        data.notes = notes;
      }
    }
  } else if (!isUpdate) {
    data.notes = '';
  }

  if (payload.followUpDate !== undefined) {
    if (payload.followUpDate === null || payload.followUpDate === '') {
      data.followUpDate = null;
      data.followUpCompleted = false;
      data.followUpCompletedAt = null;
    } else {
      const parsedFollowUp = parseStrictDate(payload.followUpDate);
      if (!parsedFollowUp) {
        errors.followUpDate = 'Please provide a valid follow-up date';
      } else {
        data.followUpDate = parsedFollowUp;
        if (payload.followUpCompleted === undefined && !isUpdate) {
          data.followUpCompleted = false;
        }
      }
    }
  }

  if (payload.followUpNote !== undefined) {
    if (payload.followUpNote !== null && typeof payload.followUpNote !== 'string') {
      errors.followUpNote = 'Follow-up note must be text';
    } else {
      const followUpNote =
        typeof payload.followUpNote === 'string' ? payload.followUpNote.trim() : '';
      if (followUpNote.length > 300) {
        errors.followUpNote = 'Follow-up note cannot exceed 300 characters';
      } else {
        data.followUpNote = followUpNote;
      }
    }
  }

  if (payload.followUpCompleted !== undefined) {
    if (typeof payload.followUpCompleted !== 'boolean') {
      errors.followUpCompleted = 'followUpCompleted must be a boolean (true or false)';
    } else {
      data.followUpCompleted = payload.followUpCompleted;
      data.followUpCompletedAt = payload.followUpCompleted ? new Date() : null;
    }
  }

  if (payload.resume !== undefined) {
    if (payload.resume === null || payload.resume === '') {
      data.resume = null;
    } else if (typeof payload.resume !== 'string' || !mongoose.isValidObjectId(payload.resume)) {
      errors.resume = 'Invalid resume reference';
    } else {
      data.resume = payload.resume;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data,
  };
}

export function validateInterviewPrepInput(payload = {}) {
  const errors = {};
  const data = {};

  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: { form: 'Request body must be a JSON object' },
      data,
    };
  }

  if (payload.interviewDateTime !== undefined) {
    if (payload.interviewDateTime === null || payload.interviewDateTime === '') {
      data.interviewDateTime = null;
    } else {
      const parsed = parseStrictDate(payload.interviewDateTime);
      if (!parsed) {
        errors.interviewDateTime = 'Please provide a valid interview date and time';
      } else {
        data.interviewDateTime = parsed;
      }
    }
  }

  if (payload.feedbackNotes !== undefined) {
    if (payload.feedbackNotes !== null && typeof payload.feedbackNotes !== 'string') {
      errors.feedbackNotes = 'Feedback notes must be text';
    } else {
      const feedbackNotes =
        typeof payload.feedbackNotes === 'string' ? payload.feedbackNotes.trim() : '';
      if (feedbackNotes.length > MAX_FEEDBACK_NOTES_LENGTH) {
        errors.feedbackNotes = `Feedback notes cannot exceed ${MAX_FEEDBACK_NOTES_LENGTH} characters`;
      } else {
        data.feedbackNotes = feedbackNotes;
      }
    }
  }

  if (payload.rounds !== undefined) {
    if (!Array.isArray(payload.rounds)) {
      errors.rounds = 'Rounds must be a list';
    } else if (payload.rounds.length > MAX_INTERVIEW_ROUNDS) {
      errors.rounds = `You can track up to ${MAX_INTERVIEW_ROUNDS} interview rounds per application`;
    } else {
      const cleanedRounds = [];
      for (let i = 0; i < payload.rounds.length; i += 1) {
        const round = payload.rounds[i];
        if (!isPlainObject(round)) {
          errors.rounds = `Round ${i + 1} must be an object`;
          break;
        }
        if (typeof round.title !== 'string' || !round.title.trim()) {
          errors.rounds = `Round ${i + 1} title is required`;
          break;
        }
        const title = round.title.trim();
        if (title.length > MAX_ROUND_TITLE_LENGTH) {
          errors.rounds = `Round ${i + 1} title cannot exceed ${MAX_ROUND_TITLE_LENGTH} characters`;
          break;
        }

        const roundType = round.roundType === undefined ? 'Technical' : round.roundType;
        if (typeof roundType !== 'string' || !INTERVIEW_ROUND_TYPES.includes(roundType)) {
          errors.rounds = `Round ${i + 1} has an invalid type. Allowed: ${INTERVIEW_ROUND_TYPES.join(', ')}`;
          break;
        }

        const status = round.status === undefined ? 'Scheduled' : round.status;
        if (typeof status !== 'string' || !INTERVIEW_ROUND_STATUSES.includes(status)) {
          errors.rounds = `Round ${i + 1} has an invalid status. Allowed: ${INTERVIEW_ROUND_STATUSES.join(', ')}`;
          break;
        }

        let dateTime = null;
        if (round.dateTime !== undefined && round.dateTime !== null && round.dateTime !== '') {
          const parsed = parseStrictDate(round.dateTime);
          if (!parsed) {
            errors.rounds = `Round ${i + 1} has an invalid date/time`;
            break;
          }
          dateTime = parsed;
        }

        if (round.notes !== undefined && round.notes !== null && typeof round.notes !== 'string') {
          errors.rounds = `Round ${i + 1} notes must be text`;
          break;
        }
        const notes = typeof round.notes === 'string' ? round.notes.trim() : '';
        if (notes.length > MAX_ROUND_NOTES_LENGTH) {
          errors.rounds = `Round ${i + 1} notes cannot exceed ${MAX_ROUND_NOTES_LENGTH} characters`;
          break;
        }

        cleanedRounds.push({
          ...(typeof round._id === 'string' && mongoose.isValidObjectId(round._id)
            ? { _id: round._id }
            : {}),
          title,
          roundType,
          dateTime,
          status,
          notes,
        });
      }
      if (!errors.rounds) {
        data.rounds = cleanedRounds;
      }
    }
  }

  for (const key of ['technicalQuestions', 'hrQuestions']) {
    if (payload[key] !== undefined) {
      if (!Array.isArray(payload[key])) {
        errors[key] = 'Questions must be a list';
      } else if (payload[key].length > MAX_PREP_QUESTIONS) {
        errors[key] = `You can track up to ${MAX_PREP_QUESTIONS} questions in this section`;
      } else {
        const cleaned = [];
        for (let i = 0; i < payload[key].length; i += 1) {
          const item = payload[key][i];
          if (!isPlainObject(item)) {
            errors[key] = `Question ${i + 1} must be an object`;
            break;
          }
          if (typeof item.question !== 'string' || !item.question.trim()) {
            errors[key] = `Question ${i + 1} text is required`;
            break;
          }
          const question = item.question.trim();
          if (question.length > MAX_QUESTION_LENGTH) {
            errors[key] = `Question ${i + 1} cannot exceed ${MAX_QUESTION_LENGTH} characters`;
            break;
          }

          if (item.answer !== undefined && item.answer !== null && typeof item.answer !== 'string') {
            errors[key] = `Question ${i + 1} answer must be text`;
            break;
          }
          const answer = typeof item.answer === 'string' ? item.answer.trim() : '';
          if (answer.length > MAX_ANSWER_LENGTH) {
            errors[key] = `Question ${i + 1} answer cannot exceed ${MAX_ANSWER_LENGTH} characters`;
            break;
          }

          if (item.practiced !== undefined && typeof item.practiced !== 'boolean') {
            errors[key] = `Question ${i + 1} practiced flag must be a boolean (true or false)`;
            break;
          }

          cleaned.push({
            ...(typeof item._id === 'string' && mongoose.isValidObjectId(item._id)
              ? { _id: item._id }
              : {}),
            question,
            answer,
            practiced: item.practiced === undefined ? false : item.practiced,
          });
        }
        if (!errors[key]) {
          data[key] = cleaned;
        }
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data,
  };
}

export function validateResumeInput(payload = {}, { hasFile = false, isUpdate = false } = {}) {
  const errors = {};
  const data = {};

  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: { form: 'Invalid resume payload' },
      data,
    };
  }

  if (!isUpdate || payload.title !== undefined) {
    if (payload.title !== undefined && typeof payload.title !== 'string') {
      errors.title = 'Resume title must be text';
    } else {
      const title = typeof payload.title === 'string' ? payload.title.trim() : '';
      if (!title) {
        errors.title = 'Resume title is required';
      } else if (title.length > 120) {
        errors.title = 'Resume title cannot exceed 120 characters';
      } else {
        data.title = title;
      }
    }
  }

  if (payload.versionTag !== undefined) {
    if (payload.versionTag !== null && typeof payload.versionTag !== 'string') {
      errors.versionTag = 'Version tag must be text';
    } else {
      const versionTag = typeof payload.versionTag === 'string' ? payload.versionTag.trim() : '';
      if (versionTag.length > 40) {
        errors.versionTag = 'Version tag cannot exceed 40 characters';
      } else {
        data.versionTag = versionTag || 'v1';
      }
    }
  }

  if (payload.resumeLink !== undefined) {
    if (payload.resumeLink !== null && typeof payload.resumeLink !== 'string') {
      errors.resumeLink = 'Resume link must be text';
    } else {
      const resumeLink = typeof payload.resumeLink === 'string' ? payload.resumeLink.trim() : '';
      if (resumeLink.length > 500) {
        errors.resumeLink = 'Resume link cannot exceed 500 characters';
      } else if (resumeLink && !isValidHttpUrl(resumeLink)) {
        errors.resumeLink = 'Resume link must start with http:// or https://';
      } else {
        data.resumeLink = resumeLink;
      }
    }
  }

  if (payload.notes !== undefined) {
    if (payload.notes !== null && typeof payload.notes !== 'string') {
      errors.notes = 'Notes must be text';
    } else {
      const notes = typeof payload.notes === 'string' ? payload.notes.trim() : '';
      if (notes.length > 1000) {
        errors.notes = 'Notes cannot exceed 1000 characters';
      } else {
        data.notes = notes;
      }
    }
  }

  if (!isUpdate && !hasFile && !data.resumeLink) {
    errors.resumeLink = 'Upload a resume file or provide a valid resume URL';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data,
  };
}

export function validateTaskInput(payload = {}, { isUpdate = false } = {}) {
  const errors = {};
  const data = {};

  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: { form: 'Request body must be a JSON object' },
      data,
    };
  }

  if (!isUpdate) {
    if (typeof payload.application !== 'string' || !mongoose.isValidObjectId(payload.application)) {
      errors.application = 'Valid application is required';
    } else {
      data.application = payload.application;
    }
  }

  if (!isUpdate || payload.title !== undefined) {
    if (payload.title !== undefined && typeof payload.title !== 'string') {
      errors.title = 'Task title must be text';
    } else {
      const title = typeof payload.title === 'string' ? payload.title.trim() : '';
      if (!title) {
        errors.title = 'Task title is required';
      } else if (title.length > 160) {
        errors.title = 'Task title cannot exceed 160 characters';
      } else {
        data.title = title;
      }
    }
  }

  if (!isUpdate || payload.category !== undefined) {
    const category = payload.category === undefined && !isUpdate ? 'Preparation' : payload.category;
    if (typeof category !== 'string' || !TASK_CATEGORIES.includes(category)) {
      errors.category = `Category must be one of: ${TASK_CATEGORIES.join(', ')}`;
    } else {
      data.category = category;
    }
  }

  if (payload.dueDate !== undefined) {
    if (payload.dueDate === null || payload.dueDate === '') {
      data.dueDate = null;
    } else {
      const parsed = parseStrictDate(payload.dueDate);
      if (!parsed) {
        errors.dueDate = 'Please provide a valid deadline date';
      } else {
        data.dueDate = parsed;
      }
    }
  }

  if (payload.completed !== undefined) {
    if (typeof payload.completed !== 'boolean') {
      errors.completed = 'completed must be a boolean (true or false)';
    } else {
      data.completed = payload.completed;
      data.completedAt = payload.completed ? new Date() : null;
    }
  }

  if (payload.notes !== undefined) {
    if (payload.notes !== null && typeof payload.notes !== 'string') {
      errors.notes = 'Task notes must be text';
    } else {
      const notes = typeof payload.notes === 'string' ? payload.notes.trim() : '';
      if (notes.length > 1000) {
        errors.notes = 'Task notes cannot exceed 1000 characters';
      } else {
        data.notes = notes;
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data,
  };
}
