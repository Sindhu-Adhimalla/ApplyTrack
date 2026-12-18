import mongoose from 'mongoose';
import Application from '../models/Application.js';
import Task, { TASK_CATEGORIES } from '../models/Task.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { validateTaskInput } from '../utils/validators.js';

function getUtcDayStart() {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

/**
 * GET /api/tasks
 */
export const getTasks = asyncHandler(async (req, res) => {
  const { applicationId, completed, category } = req.query;
  const filter = { user: req.user._id };

  if (applicationId) {
    if (!mongoose.isValidObjectId(applicationId)) {
      throw new AppError('Invalid application ID.', 400);
    }
    filter.application = applicationId;
  }

  if (completed !== undefined && completed !== '') {
    if (completed === 'true') {
      filter.completed = true;
    } else if (completed === 'false') {
      filter.completed = false;
    } else {
      throw new AppError('Invalid completed filter. Allowed: true, false', 400);
    }
  }

  if (category && category !== 'All') {
    if (!TASK_CATEGORIES.includes(category)) {
      throw new AppError(`Invalid task category. Allowed: All, ${TASK_CATEGORIES.join(', ')}`, 400);
    }
    filter.category = category;
  }

  const [tasks, allUserTasks] = await Promise.all([
    Task.find(filter)
      .populate('application', '_id company role status')
      .sort({ completed: 1, dueDate: 1, createdAt: -1 })
      .lean(),
    Task.find({ user: req.user._id }).select('completed dueDate').lean(),
  ]);

  const startOfToday = getUtcDayStart();
  const summary = {
    total: allUserTasks.length,
    pending: 0,
    overdue: 0,
    completed: 0,
  };

  for (const item of allUserTasks) {
    if (item.completed) {
      summary.completed += 1;
    } else {
      summary.pending += 1;
      if (item.dueDate && new Date(item.dueDate) < startOfToday) {
        summary.overdue += 1;
      }
    }
  }

  res.status(200).json({ tasks, summary });
});

/**
 * POST /api/tasks
 */
export const createTask = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validateTaskInput(req.body, { isUpdate: false });
  if (!valid) {
    throw new AppError('Please fix the highlighted task errors.', 400, errors);
  }

  const appExists = await Application.findOne({
    _id: data.application,
    user: req.user._id,
  }).select('_id');
  if (!appExists) {
    throw new AppError('Referenced job application not found.', 404);
  }

  const created = await Task.create({
    ...data,
    user: req.user._id,
  });

  const task = await Task.findById(created._id)
    .populate('application', '_id company role status')
    .lean();

  res.status(201).json({
    message: 'Task created successfully',
    task,
  });
});

/**
 * PUT /api/tasks/:id
 */
export const updateTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid task ID.', 400);
  }

  const { valid, errors, data } = validateTaskInput(req.body, { isUpdate: true });
  if (!valid) {
    throw new AppError('Please fix the highlighted task errors.', 400, errors);
  }

  if (Object.keys(data).length === 0) {
    throw new AppError('Provide at least one field to update.', 400);
  }

  const task = await Task.findOneAndUpdate(
    { _id: id, user: req.user._id },
    { $set: data },
    { new: true, runValidators: true }
  )
    .populate('application', '_id company role status')
    .lean();

  if (!task) {
    throw new AppError('Task not found.', 404);
  }

  res.status(200).json({
    message: 'Task updated successfully',
    task,
  });
});

/**
 * PATCH /api/tasks/:id/toggle
 */
export const toggleTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid task ID.', 400);
  }

  const existing = await Task.findOne({ _id: id, user: req.user._id });
  if (!existing) {
    throw new AppError('Task not found.', 404);
  }

  existing.completed = !existing.completed;
  existing.completedAt = existing.completed ? new Date() : null;
  await existing.save();

  const task = await Task.findById(existing._id)
    .populate('application', '_id company role status')
    .lean();

  res.status(200).json({
    message: task.completed ? 'Task marked as completed' : 'Task marked as pending',
    task,
  });
});

/**
 * DELETE /api/tasks/:id
 */
export const deleteTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid task ID.', 400);
  }

  const deleted = await Task.findOneAndDelete({ _id: id, user: req.user._id });
  if (!deleted) {
    throw new AppError('Task not found.', 404);
  }

  res.status(200).json({
    message: 'Task deleted successfully',
    id,
  });
});
