import mongoose from 'mongoose';

export const APPLICATION_STATUSES = ['Applied', 'Assessment', 'Interview', 'Offer', 'Rejected'];
export const INTERVIEW_ROUND_TYPES = [
  'Phone Screen',
  'Technical',
  'System Design',
  'HR',
  'Final',
  'Other',
];
export const INTERVIEW_ROUND_STATUSES = ['Scheduled', 'Completed', 'Cancelled'];

const interviewRoundSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    roundType: {
      type: String,
      enum: INTERVIEW_ROUND_TYPES,
      default: 'Technical',
    },
    dateTime: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: INTERVIEW_ROUND_STATUSES,
      default: 'Scheduled',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
  },
  { _id: true }
);

const prepQuestionSchema = new mongoose.Schema(
  {
    question: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    answer: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    practiced: {
      type: Boolean,
      default: false,
    },
  },
  { _id: true }
);

const applicationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    company: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      maxlength: [120, 'Company name cannot exceed 120 characters'],
    },
    role: {
      type: String,
      required: [true, 'Job role is required'],
      trim: true,
      maxlength: [120, 'Job role cannot exceed 120 characters'],
    },
    status: {
      type: String,
      enum: {
        values: APPLICATION_STATUSES,
        message: 'Status must be Applied, Assessment, Interview, Offer, or Rejected',
      },
      default: 'Applied',
      index: true,
    },
    dateApplied: {
      type: Date,
      required: [true, 'Date applied is required'],
      default: Date.now,
    },
    jobLink: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Job link cannot exceed 500 characters'],
      validate: {
        validator(value) {
          if (!value) return true;
          try {
            const parsed = new URL(value);
            return parsed.protocol === 'http:' || parsed.protocol === 'https:';
          } catch {
            return false;
          }
        },
        message: 'Job link must be a valid http:// or https:// URL',
      },
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [2000, 'Notes cannot exceed 2000 characters'],
    },
    followUpDate: {
      type: Date,
      default: null,
      index: true,
    },
    followUpNote: {
      type: String,
      trim: true,
      maxlength: [300, 'Follow-up note cannot exceed 300 characters'],
      default: '',
    },
    followUpCompleted: {
      type: Boolean,
      default: false,
    },
    followUpCompletedAt: {
      type: Date,
      default: null,
    },
    resume: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      default: null,
    },
    interviewPrep: {
      interviewDateTime: {
        type: Date,
        default: null,
      },
      rounds: {
        type: [interviewRoundSchema],
        default: [],
      },
      technicalQuestions: {
        type: [prepQuestionSchema],
        default: [],
      },
      hrQuestions: {
        type: [prepQuestionSchema],
        default: [],
      },
      feedbackNotes: {
        type: String,
        trim: true,
        maxlength: [3000, 'Interview feedback cannot exceed 3000 characters'],
        default: '',
      },
    },
  },
  {
    timestamps: true,
  }
);

applicationSchema.index({ user: 1, dateApplied: -1, createdAt: -1 });

const Application = mongoose.model('Application', applicationSchema);

export default Application;
