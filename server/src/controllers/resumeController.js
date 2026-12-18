import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import Application from '../models/Application.js';
import Resume from '../models/Resume.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import {
  RESUME_UPLOAD_DIR,
  getUserStorageQuotaBytes,
  validateUploadedResumeContent,
} from '../middleware/upload.js';
import { validateResumeInput } from '../utils/validators.js';

async function removeStoredFile(storedFileName) {
  if (!storedFileName) return;
  const fullPath = path.join(RESUME_UPLOAD_DIR, path.basename(storedFileName));
  try {
    await fs.unlink(fullPath);
  } catch {
    // Ignore missing files on cleanup.
  }
}

async function getUserStorageUsageBytes(userId, excludeResumeId = null) {
  const match = { user: new mongoose.Types.ObjectId(userId) };
  if (excludeResumeId) {
    match._id = { $ne: new mongoose.Types.ObjectId(excludeResumeId) };
  }
  const rows = await Resume.aggregate([
    { $match: match },
    { $group: { _id: null, totalBytes: { $sum: '$fileSize' } } },
  ]);
  return rows[0]?.totalBytes || 0;
}

async function enforceUserStorageQuota(userId, newFileSize, excludeResumeId = null) {
  const quotaBytes = getUserStorageQuotaBytes();
  const usedBytes = await getUserStorageUsageBytes(userId, excludeResumeId);
  if (usedBytes + newFileSize > quotaBytes) {
    const quotaMb = Math.round((quotaBytes / (1024 * 1024)) * 10) / 10;
    throw new AppError(
      `Storage quota exceeded (${quotaMb} MB limit per user). Delete an older file or use an external link.`,
      413
    );
  }
}

/**
 * GET /api/resumes
 * Lists all resumes owned by the user along with company usage and storage quota.
 */
export const getResumes = asyncHandler(async (req, res) => {
  const [resumes, applications, usedBytes] = await Promise.all([
    Resume.find({ user: req.user._id }).sort({ createdAt: -1 }).lean(),
    Application.find({ user: req.user._id, resume: { $ne: null } })
      .select('_id company role status dateApplied resume')
      .sort({ dateApplied: -1 })
      .lean(),
    getUserStorageUsageBytes(req.user._id),
  ]);

  const usageMap = new Map();
  for (const app of applications) {
    const key = app.resume?.toString();
    if (!key) continue;
    if (!usageMap.has(key)) {
      usageMap.set(key, []);
    }
    usageMap.get(key).push({
      _id: app._id,
      company: app.company,
      role: app.role,
      status: app.status,
      dateApplied: app.dateApplied,
    });
  }

  const enrichedResumes = resumes.map((resume) => ({
    ...resume,
    usedBy: usageMap.get(resume._id.toString()) || [],
  }));

  res.status(200).json({
    resumes: enrichedResumes,
    storage: {
      usedBytes,
      quotaBytes: getUserStorageQuotaBytes(),
    },
  });
});

/**
 * POST /api/resumes
 * Supports multipart/form-data file upload and/or external resumeLink JSON.
 */
export const createResume = asyncHandler(async (req, res) => {
  const uploadedFileName = req.file?.filename || '';

  try {
    const hasFile = Boolean(req.file);
    const { valid, errors, data } = validateResumeInput(req.body, {
      hasFile,
      isUpdate: false,
    });

    if (!valid) {
      throw new AppError('Please fix the highlighted resume errors.', 400, errors);
    }

    if (req.file) {
      await validateUploadedResumeContent(req.file.filename, req.file.originalname);
      await enforceUserStorageQuota(req.user._id, req.file.size);
    }

    const resume = await Resume.create({
      ...data,
      user: req.user._id,
      fileName: req.file?.originalname || '',
      storedFileName: uploadedFileName,
      mimeType: req.file?.mimetype || '',
      fileSize: req.file?.size || 0,
    });

    res.status(201).json({
      message: 'Resume saved successfully',
      resume: { ...resume.toObject(), usedBy: [] },
    });
  } catch (error) {
    if (uploadedFileName) {
      await removeStoredFile(uploadedFileName);
    }
    throw error;
  }
});

/**
 * PUT /api/resumes/:id
 * Safely saves the replacement before deleting any prior uploaded file.
 */
export const updateResume = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const uploadedFileName = req.file?.filename || '';

  try {
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError('Invalid resume ID.', 400);
    }

    const existing = await Resume.findOne({ _id: id, user: req.user._id });
    if (!existing) {
      throw new AppError('Resume not found.', 404);
    }

    const hasFile = Boolean(req.file) || Boolean(existing.storedFileName);
    const { valid, errors, data } = validateResumeInput(req.body, {
      hasFile,
      isUpdate: true,
    });

    if (!valid) {
      throw new AppError('Please fix the highlighted resume errors.', 400, errors);
    }

    const nextLink = data.resumeLink !== undefined ? data.resumeLink : existing.resumeLink;
    if (!req.file && !existing.storedFileName && !nextLink) {
      throw new AppError('Upload a resume file or provide a valid resume URL.', 400, {
        resumeLink: 'Upload a resume file or provide a valid resume URL',
      });
    }

    if (req.file) {
      await validateUploadedResumeContent(req.file.filename, req.file.originalname);
      await enforceUserStorageQuota(req.user._id, req.file.size, existing._id);
    }

    const previousStoredFileName = existing.storedFileName;

    if (req.file) {
      existing.fileName = req.file.originalname;
      existing.storedFileName = uploadedFileName;
      existing.mimeType = req.file.mimetype;
      existing.fileSize = req.file.size;
    }

    if (data.title !== undefined) existing.title = data.title;
    if (data.versionTag !== undefined) existing.versionTag = data.versionTag;
    if (data.resumeLink !== undefined) existing.resumeLink = data.resumeLink;
    if (data.notes !== undefined) existing.notes = data.notes;

    await existing.save();

    // Only delete the old file AFTER the replacement has been saved in MongoDB.
    if (
      req.file &&
      previousStoredFileName &&
      previousStoredFileName !== uploadedFileName
    ) {
      await removeStoredFile(previousStoredFileName);
    }

    res.status(200).json({
      message: 'Resume updated successfully',
      resume: existing,
    });
  } catch (error) {
    if (uploadedFileName) {
      await removeStoredFile(uploadedFileName);
    }
    throw error;
  }
});

/**
 * GET /api/resumes/:id/download
 */
export const downloadResume = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid resume ID.', 400);
  }

  const resume = await Resume.findOne({ _id: id, user: req.user._id });
  if (!resume) {
    throw new AppError('Resume not found.', 404);
  }

  if (!resume.storedFileName) {
    throw new AppError('This resume uses an external link and has no uploaded file.', 404);
  }

  const fullPath = path.join(RESUME_UPLOAD_DIR, path.basename(resume.storedFileName));
  try {
    await fs.access(fullPath);
  } catch {
    throw new AppError('Uploaded resume file is missing from storage.', 404);
  }

  res.download(fullPath, resume.fileName || resume.storedFileName, (err) => {
    if (err && !res.headersSent) {
      next(new AppError('Failed to download resume file.', 500));
    }
  });
});

/**
 * DELETE /api/resumes/:id
 */
export const deleteResume = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid resume ID.', 400);
  }

  const existing = await Resume.findOne({ _id: id, user: req.user._id });
  if (!existing) {
    throw new AppError('Resume not found.', 404);
  }

  await Application.updateMany(
    { user: req.user._id, resume: existing._id },
    { $set: { resume: null } }
  );
  await Resume.deleteOne({ _id: existing._id, user: req.user._id });
  await removeStoredFile(existing.storedFileName);

  res.status(200).json({
    message: 'Resume deleted successfully',
    id,
  });
});
