import mongoose from 'mongoose';

export const TASK_CATEGORIES = [
  'Online Assessment',
  'Coding Test',
  'Document Submission',
  'Preparation',
  'Other',
];

const taskSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: [true, 'Linked application is required'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      maxlength: [160, 'Task title cannot exceed 160 characters'],
    },
    category: {
      type: String,
      enum: {
        values: TASK_CATEGORIES,
        message: `Category must be one of: ${TASK_CATEGORIES.join(', ')}`,
      },
      default: 'Preparation',
    },
    dueDate: {
      type: Date,
      default: null,
    },
    completed: {
      type: Boolean,
      default: false,
      index: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Task notes cannot exceed 1000 characters'],
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

taskSchema.index({ user: 1, completed: 1, dueDate: 1 });

const Task = mongoose.model('Task', taskSchema);

export default Task;
