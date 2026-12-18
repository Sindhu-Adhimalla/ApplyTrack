import mongoose from 'mongoose';
import Application, { APPLICATION_STATUSES } from '../models/Application.js';
import Resume from '../models/Resume.js';
import Task from '../models/Task.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import {
  escapeRegex,
  validateApplicationInput,
  validateInterviewPrepInput,
} from '../utils/validators.js';

const RESUME_POPULATE_FIELDS = '_id title versionTag resumeLink fileName';

function getUtcDayStart() {
  const now = new Date();
  now.setUTCHours(0, 0, 0, 0);
  return now;
}

async function ensureOwnedResume(resumeId, userId) {
  if (!resumeId) return;
  const resume = await Resume.findOne({ _id: resumeId, user: userId }).select('_id');
  if (!resume) {
    throw new AppError('Selected resume does not exist.', 400, {
      resume: 'Selected resume was not found',
    });
  }
}

/**
 * Compute per-status application counts and follow-up summary for a user.
 * @param {mongoose.Types.ObjectId} userId
 */
async function computeUserStats(userId) {
  const startOfToday = getUtcDayStart();
  const objectUserId = new mongoose.Types.ObjectId(userId);

  const [statusRows, overdueFollowUps, upcomingFollowUps] = await Promise.all([
    Application.aggregate([
      { $match: { user: objectUserId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Application.countDocuments({
      user: objectUserId,
      followUpDate: { $ne: null, $lt: startOfToday },
      followUpCompleted: { $ne: true },
    }),
    Application.countDocuments({
      user: objectUserId,
      followUpDate: { $ne: null, $gte: startOfToday },
      followUpCompleted: { $ne: true },
    }),
  ]);

  const counts = {
    Total: 0,
    Applied: 0,
    Assessment: 0,
    Interview: 0,
    Offer: 0,
    Rejected: 0,
    overdueFollowUps,
    upcomingFollowUps,
  };

  for (const row of statusRows) {
    if (Object.prototype.hasOwnProperty.call(counts, row._id)) {
      counts[row._id] = row.count;
      counts.Total += row.count;
    }
  }

  return counts;
}

/**
 * GET /api/applications
 */
export const getApplications = asyncHandler(async (req, res) => {
  const { search, status, followUp } = req.query;
  const filter = { user: req.user._id };
  const startOfToday = getUtcDayStart();

  if (typeof status === 'string' && status.trim() && status.trim() !== 'All') {
    const trimmedStatus = status.trim();
    if (!APPLICATION_STATUSES.includes(trimmedStatus)) {
      throw new AppError(
        `Invalid status filter. Allowed: All, ${APPLICATION_STATUSES.join(', ')}`,
        400
      );
    }
    filter.status = trimmedStatus;
  }

  if (typeof search === 'string' && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ company: regex }, { role: regex }];
  }

  if (followUp !== undefined && followUp !== '') {
    if (followUp === 'overdue') {
      filter.followUpDate = { $ne: null, $lt: startOfToday };
      filter.followUpCompleted = { $ne: true };
    } else if (followUp === 'upcoming') {
      filter.followUpDate = { $ne: null, $gte: startOfToday };
      filter.followUpCompleted = { $ne: true };
    } else if (followUp === 'pending') {
      filter.followUpDate = { $ne: null };
      filter.followUpCompleted = { $ne: true };
    } else if (followUp === 'completed') {
      filter.followUpDate = { $ne: null };
      filter.followUpCompleted = true;
    } else {
      throw new AppError(
        'Invalid followUp filter. Allowed: overdue, upcoming, pending, completed',
        400
      );
    }
  }

  const [applications, stats] = await Promise.all([
    Application.find(filter)
      .populate('resume', RESUME_POPULATE_FIELDS)
      .sort({ dateApplied: -1, createdAt: -1 }),
    computeUserStats(req.user._id),
  ]);

  res.status(200).json({
    applications,
    stats,
  });
});

/**
 * GET /api/applications/stats
 */
export const getApplicationStats = asyncHandler(async (req, res) => {
  const stats = await computeUserStats(req.user._id);
  res.status(200).json({ stats });
});

/**
 * GET /api/applications/analytics
 */
export const getApplicationAnalytics = asyncHandler(async (req, res) => {
  const apps = await Application.find({ user: req.user._id })
    .populate('resume', RESUME_POPULATE_FIELDS)
    .sort({ dateApplied: 1 })
    .lean();

  const totalApplications = apps.length;
  const byStatus = {
    Applied: 0,
    Assessment: 0,
    Interview: 0,
    Offer: 0,
    Rejected: 0,
  };

  const startOfToday = getUtcDayStart();
  let overdueFollowUps = 0;
  let upcomingFollowUps = 0;
  let completedFollowUps = 0;

  const monthlyMap = new Map();
  const companyMap = new Map();
  const resumeMap = new Map();

  for (const app of apps) {
    if (Object.prototype.hasOwnProperty.call(byStatus, app.status)) {
      byStatus[app.status] += 1;
    }

    if (app.followUpDate) {
      if (app.followUpCompleted) {
        completedFollowUps += 1;
      } else if (new Date(app.followUpDate) < startOfToday) {
        overdueFollowUps += 1;
      } else {
        upcomingFollowUps += 1;
      }
    }

    // Monthly trend bucket
    const appliedDate = app.dateApplied ? new Date(app.dateApplied) : new Date(app.createdAt);
    const monthKey = `${appliedDate.getUTCFullYear()}-${String(appliedDate.getUTCMonth() + 1).padStart(2, '0')}`;
    const monthLabel = appliedDate.toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });

    if (!monthlyMap.has(monthKey)) {
      monthlyMap.set(monthKey, {
        month: monthKey,
        label: monthLabel,
        count: 0,
        interviews: 0,
        offers: 0,
        rejections: 0,
      });
    }
    const monthEntry = monthlyMap.get(monthKey);
    monthEntry.count += 1;
    if (app.status === 'Interview' || app.status === 'Offer') monthEntry.interviews += 1;
    if (app.status === 'Offer') monthEntry.offers += 1;
    if (app.status === 'Rejected') monthEntry.rejections += 1;

    // Company stats bucket (case-insensitive grouping, preserving display name)
    const companyKey = (app.company || '').trim().toLowerCase();
    if (!companyMap.has(companyKey)) {
      companyMap.set(companyKey, {
        company: app.company,
        total: 0,
        Applied: 0,
        Assessment: 0,
        Interview: 0,
        Offer: 0,
        Rejected: 0,
        lastApplied: appliedDate,
      });
    }
    const companyEntry = companyMap.get(companyKey);
    companyEntry.total += 1;
    if (Object.prototype.hasOwnProperty.call(companyEntry, app.status)) {
      companyEntry[app.status] += 1;
    }
    if (appliedDate > new Date(companyEntry.lastApplied)) {
      companyEntry.lastApplied = appliedDate;
    }

    // Resume effectiveness bucket
    if (app.resume) {
      const resumeKey = app.resume._id.toString();
      if (!resumeMap.has(resumeKey)) {
        resumeMap.set(resumeKey, {
          resumeId: resumeKey,
          title: app.resume.title,
          versionTag: app.resume.versionTag,
          applicationsCount: 0,
          interviewOrOfferCount: 0,
        });
      }
      const resumeEntry = resumeMap.get(resumeKey);
      resumeEntry.applicationsCount += 1;
      if (app.status === 'Interview' || app.status === 'Offer') {
        resumeEntry.interviewOrOfferCount += 1;
      }
    }
  }

  const pct = (part) =>
    totalApplications === 0 ? 0 : Math.round((part / totalApplications) * 1000) / 10;

  const interviewReachedCount = byStatus.Interview + byStatus.Offer;
  const assessmentReachedCount = byStatus.Assessment + byStatus.Interview + byStatus.Offer;

  const monthlyTrends = Array.from(monthlyMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  const companyStats = Array.from(companyMap.values()).sort(
    (a, b) => b.total - a.total || new Date(b.lastApplied) - new Date(a.lastApplied)
  );

  const resumeStats = Array.from(resumeMap.values()).sort(
    (a, b) => b.applicationsCount - a.applicationsCount
  );

  res.status(200).json({
    summary: {
      totalApplications,
      byStatus,
      interviewConversionRate: pct(interviewReachedCount),
      assessmentConversionRate: pct(assessmentReachedCount),
      rejectionRate: pct(byStatus.Rejected),
      offerRate: pct(byStatus.Offer),
      overdueFollowUps,
      upcomingFollowUps,
      completedFollowUps,
    },
    monthlyTrends,
    companyStats,
    resumeStats,
  });
});

/**
 * GET /api/applications/:id
 */
export const getApplicationById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid application ID.', 400);
  }

  const application = await Application.findOne({ _id: id, user: req.user._id }).populate(
    'resume',
    RESUME_POPULATE_FIELDS
  );
  if (!application) {
    throw new AppError('Job application not found.', 404);
  }

  res.status(200).json({ application });
});

/**
 * POST /api/applications
 */
export const createApplication = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validateApplicationInput(req.body, { isUpdate: false });
  if (!valid) {
    throw new AppError('Please fix the highlighted validation errors.', 400, errors);
  }

  if (data.resume) {
    await ensureOwnedResume(data.resume, req.user._id);
  }

  const created = await Application.create({
    ...data,
    user: req.user._id,
  });

  const [application, stats] = await Promise.all([
    Application.findById(created._id).populate('resume', RESUME_POPULATE_FIELDS),
    computeUserStats(req.user._id),
  ]);

  res.status(201).json({
    message: 'Application added successfully',
    application,
    stats,
  });
});

/**
 * PUT /api/applications/:id
 */
export const updateApplication = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid application ID.', 400);
  }

  const { valid, errors, data } = validateApplicationInput(req.body, { isUpdate: true });
  if (!valid) {
    throw new AppError('Please fix the highlighted validation errors.', 400, errors);
  }

  if (Object.keys(data).length === 0) {
    throw new AppError('Provide at least one field to update.', 400);
  }

  if (data.resume) {
    await ensureOwnedResume(data.resume, req.user._id);
  }

  const application = await Application.findOneAndUpdate(
    { _id: id, user: req.user._id },
    { $set: data },
    { new: true, runValidators: true }
  ).populate('resume', RESUME_POPULATE_FIELDS);

  if (!application) {
    throw new AppError('Job application not found.', 404);
  }

  const stats = await computeUserStats(req.user._id);

  res.status(200).json({
    message: 'Application updated successfully',
    application,
    stats,
  });
});

/**
 * PATCH /api/applications/:id/status
 * Quick Kanban stage transition endpoint.
 */
export const updateApplicationStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid application ID.', 400);
  }

  const { status } = req.body || {};
  if (typeof status !== 'string' || !APPLICATION_STATUSES.includes(status)) {
    throw new AppError(`Status must be one of: ${APPLICATION_STATUSES.join(', ')}`, 400, {
      status: 'Invalid application stage',
    });
  }

  const application = await Application.findOneAndUpdate(
    { _id: id, user: req.user._id },
    { $set: { status } },
    { new: true, runValidators: true }
  ).populate('resume', RESUME_POPULATE_FIELDS);

  if (!application) {
    throw new AppError('Job application not found.', 404);
  }

  const stats = await computeUserStats(req.user._id);

  res.status(200).json({
    message: `Moved ${application.company} to ${status}`,
    application,
    stats,
  });
});

/**
 * PATCH /api/applications/:id/follow-up
 * Updates follow-up reminder date/note or marks reminder completed/reopened.
 */
export const updateApplicationFollowUp = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid application ID.', 400);
  }

  const { valid, errors, data } = validateApplicationInput(req.body, { isUpdate: true });
  if (!valid) {
    throw new AppError('Please fix the follow-up validation errors.', 400, errors);
  }

  const allowedUpdates = {};
  for (const key of ['followUpDate', 'followUpNote', 'followUpCompleted', 'followUpCompletedAt']) {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      allowedUpdates[key] = data[key];
    }
  }

  if (Object.keys(allowedUpdates).length === 0) {
    throw new AppError('Provide follow-up details to update.', 400);
  }

  const application = await Application.findOneAndUpdate(
    { _id: id, user: req.user._id },
    { $set: allowedUpdates },
    { new: true, runValidators: true }
  ).populate('resume', RESUME_POPULATE_FIELDS);

  if (!application) {
    throw new AppError('Job application not found.', 404);
  }

  const stats = await computeUserStats(req.user._id);

  res.status(200).json({
    message: 'Follow-up reminder updated',
    application,
    stats,
  });
});

/**
 * PUT /api/applications/:id/interview-prep
 * Saves interview date/time, rounds, technical & HR questions, and feedback notes.
 */
export const updateInterviewPrep = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid application ID.', 400);
  }

  const { valid, errors, data } = validateInterviewPrepInput(req.body);
  if (!valid) {
    throw new AppError('Please fix the interview preparation errors.', 400, errors);
  }

  const updateFields = {};
  for (const [key, value] of Object.entries(data)) {
    updateFields[`interviewPrep.${key}`] = value;
  }

  if (Object.keys(updateFields).length === 0) {
    throw new AppError('Provide at least one interview preparation field to update.', 400);
  }

  const application = await Application.findOneAndUpdate(
    { _id: id, user: req.user._id },
    { $set: updateFields },
    { new: true, runValidators: true }
  ).populate('resume', RESUME_POPULATE_FIELDS);

  if (!application) {
    throw new AppError('Job application not found.', 404);
  }

  res.status(200).json({
    message: 'Interview preparation updated',
    application,
  });
});

/**
 * DELETE /api/applications/:id
 */
export const deleteApplication = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid application ID.', 400);
  }

  const application = await Application.findOneAndDelete({ _id: id, user: req.user._id });
  if (!application) {
    throw new AppError('Job application not found.', 404);
  }

  await Task.deleteMany({ application: id, user: req.user._id });
  const stats = await computeUserStats(req.user._id);

  res.status(200).json({
    message: 'Application deleted successfully',
    id,
    stats,
  });
});
