import mongoose from 'mongoose';

const resumeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Resume title is required'],
      trim: true,
      maxlength: [120, 'Resume title cannot exceed 120 characters'],
    },
    versionTag: {
      type: String,
      trim: true,
      maxlength: [40, 'Version tag cannot exceed 40 characters'],
      default: 'v1',
    },
    resumeLink: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Resume link cannot exceed 500 characters'],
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
        message: 'Resume link must be a valid http:// or https:// URL',
      },
    },
    fileName: {
      type: String,
      trim: true,
      default: '',
    },
    storedFileName: {
      type: String,
      trim: true,
      default: '',
    },
    mimeType: {
      type: String,
      trim: true,
      default: '',
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

resumeSchema.index({ user: 1, createdAt: -1 });

const Resume = mongoose.model('Resume', resumeSchema);

export default Resume;
