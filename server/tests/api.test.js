import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { resetRateLimiters } from '../src/middleware/rateLimiter.js';
import { RESUME_UPLOAD_DIR } from '../src/middleware/upload.js';
import User from '../src/models/User.js';
import Application from '../src/models/Application.js';
import Resume from '../src/models/Resume.js';
import Task from '../src/models/Task.js';
import RevokedToken from '../src/models/RevokedToken.js';

let mongoServer;
let app;

const SAMPLE_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n');

async function countUploadedFiles() {
  try {
    const files = await fs.readdir(RESUME_UPLOAD_DIR);
    return files.length;
  } catch {
    return 0;
  }
}

async function clearUploadedFiles() {
  try {
    const files = await fs.readdir(RESUME_UPLOAD_DIR);
    await Promise.all(files.map((f) => fs.unlink(path.join(RESUME_UPLOAD_DIR, f))));
  } catch {
    // Ignore if upload dir does not exist yet
  }
}

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test_jwt_secret_for_integration_tests';
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());
  app = createApp();
});

after(async () => {
  await clearUploadedFiles();
  await disconnectDB();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  resetRateLimiters();
  delete process.env.RESUME_STORAGE_QUOTA_BYTES;
  delete process.env.CLIENT_ORIGIN;
  process.env.NODE_ENV = 'test';
  await clearUploadedFiles();
  await Promise.all([
    User.deleteMany({}),
    Application.deleteMany({}),
    Resume.deleteMany({}),
    Task.deleteMany({}),
    RevokedToken.deleteMany({}),
  ]);
});

async function registerUser(overrides = {}) {
  const payload = {
    name: 'Adhimalla Sindhu',
    email: 'sindhu@example.com',
    password: 'Password123',
    ...overrides,
  };
  return request(app).post('/api/auth/register').send(payload);
}

describe('Health, Auth, Rate Limiting, Token Revocation & CORS', () => {
  it('returns service health status', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  it('registers a user with a hashed password and returns a JWT', async () => {
    const res = await registerUser();
    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'sindhu@example.com');
    assert.equal(res.body.user.password, undefined);

    const saved = await User.findOne({ email: 'sindhu@example.com' }).select('+password');
    assert.ok(saved);
    assert.notEqual(saved.password, 'Password123');
    assert.ok(saved.password.startsWith('$2'));
  });

  it('rejects duplicate email registration and invalid inputs', async () => {
    await registerUser();
    const dupRes = await registerUser();
    assert.equal(dupRes.status, 409);

    const invalidRes = await registerUser({ name: 'A', email: 'bad-email', password: '123' });
    assert.equal(invalidRes.status, 400);
    assert.ok(invalidRes.body.errors.name);
    assert.ok(invalidRes.body.errors.email);
    assert.ok(invalidRes.body.errors.password);
  });

  it('logs in valid users, rejects wrong password, and safely revokes logged-out token only', async () => {
    await registerUser();

    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'sindhu@example.com', password: 'WrongPassword' });
    assert.equal(badLogin.status, 401);

    const session1 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'sindhu@example.com', password: 'Password123' });
    assert.equal(session1.status, 200);

    const session2 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'sindhu@example.com', password: 'Password123' });
    assert.equal(session2.status, 200);

    const unauthMe = await request(app).get('/api/auth/me');
    assert.equal(unauthMe.status, 401);

    // Logout session1 with its token -> session1 revoked, session2 stays valid
    const logoutWithToken = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${session1.body.token}`);
    assert.equal(logoutWithToken.status, 200);

    const meRevoked = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${session1.body.token}`);
    assert.equal(meRevoked.status, 401);

    const meActive = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${session2.body.token}`);
    assert.equal(meActive.status, 200);
    assert.equal(meActive.body.user.email, 'sindhu@example.com');

    // Backwards-compatible logout without token still returns 200
    const logoutNoToken = await request(app).post('/api/auth/logout');
    assert.equal(logoutNoToken.status, 200);
  });

  it('enforces rate limiting on login and registration endpoints', async () => {
    await registerUser();

    // Default limit is 10 per window; exhaust login attempts
    for (let i = 0; i < 10; i += 1) {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'sindhu@example.com', password: 'WrongPassword' });
      assert.equal(res.status, 401);
    }

    const blockedLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'sindhu@example.com', password: 'Password123' });
    assert.equal(blockedLogin.status, 429);

    // Exhaust registration attempts (already used 1 above -> 9 more allowed)
    for (let i = 0; i < 9; i += 1) {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Test User', email: `user${i}@example.com`, password: 'Password123' });
      assert.equal(res.status, 201);
    }

    const blockedRegister = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Test User', email: 'extra@example.com', password: 'Password123' });
    assert.equal(blockedRegister.status, 429);
  });

  it('restricts CORS to configured origins in production while preserving local dev', async () => {
    // Local dev allows localhost:5173
    const devRes = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    assert.equal(devRes.status, 200);
    assert.equal(devRes.headers['access-control-allow-origin'], 'http://localhost:5173');

    // Production without CLIENT_ORIGIN rejects arbitrary origins
    process.env.NODE_ENV = 'production';
    delete process.env.CLIENT_ORIGIN;
    const prodBlocked = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');
    assert.equal(prodBlocked.status, 403);
    assert.equal(prodBlocked.headers['access-control-allow-origin'], undefined);

    // Production with explicit CLIENT_ORIGIN allows listed origin and blocks others
    process.env.CLIENT_ORIGIN = 'https://app.jobtrack.example, https://admin.jobtrack.example';
    const prodAllowed = await request(app)
      .get('/api/health')
      .set('Origin', 'https://app.jobtrack.example');
    assert.equal(prodAllowed.status, 200);
    assert.equal(
      prodAllowed.headers['access-control-allow-origin'],
      'https://app.jobtrack.example'
    );

    const prodRejected = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');
    assert.equal(prodRejected.status, 403);
  });
});

describe('Strict Input & Boolean Validation', () => {
  it('rejects non-boolean strings and numbers for followUpCompleted and task completed', async () => {
    const reg = await registerUser();
    const token = reg.body.token;

    const appRes = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${token}`)
      .send({
        company: 'Frigga Cloud',
        role: 'Intern',
        followUpDate: '2026-12-28',
      });
    assert.equal(appRes.status, 201);
    const appId = appRes.body.application._id;

    const invalidBooleans = ['false', 'true', 'yes', 'no', '1', 1, 0, null];
    for (const badValue of invalidBooleans) {
      const followUpRes = await request(app)
        .patch(`/api/applications/${appId}/follow-up`)
        .set('Authorization', `Bearer ${token}`)
        .send({ followUpCompleted: badValue });
      assert.equal(followUpRes.status, 400, `Expected 400 for followUpCompleted=${JSON.stringify(badValue)}`);
      assert.ok(followUpRes.body.errors.followUpCompleted);

      const appPutRes = await request(app)
        .put(`/api/applications/${appId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ followUpCompleted: badValue });
      assert.equal(appPutRes.status, 400);
      assert.ok(appPutRes.body.errors.followUpCompleted);

      const taskCreateRes = await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${token}`)
        .send({
          application: appId,
          title: 'Coding test',
          completed: badValue,
        });
      assert.equal(taskCreateRes.status, 400, `Expected 400 for task completed=${JSON.stringify(badValue)}`);
      assert.ok(taskCreateRes.body.errors.completed);
    }

    // Valid booleans succeed
    const okFollowUp = await request(app)
      .patch(`/api/applications/${appId}/follow-up`)
      .set('Authorization', `Bearer ${token}`)
      .send({ followUpCompleted: true });
    assert.equal(okFollowUp.status, 200);
    assert.equal(okFollowUp.body.application.followUpCompleted, true);

    const reopenFollowUp = await request(app)
      .patch(`/api/applications/${appId}/follow-up`)
      .set('Authorization', `Bearer ${token}`)
      .send({ followUpCompleted: false });
    assert.equal(reopenFollowUp.status, 200);
    assert.equal(reopenFollowUp.body.application.followUpCompleted, false);

    const okTask = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ application: appId, title: 'Valid task', completed: false });
    assert.equal(okTask.status, 201);
    const taskId = okTask.body.task._id;

    const badTaskPut = await request(app)
      .put(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ completed: 'false' });
    assert.equal(badTaskPut.status, 400);
    assert.ok(badTaskPut.body.errors.completed);
  });

  it('rejects invalid calendar dates, non-string types, and invalid query filters', async () => {
    const reg = await registerUser();
    const token = reg.body.token;

    const invalidApp = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${token}`)
      .send({
        company: 12345,
        role: '',
        dateApplied: '2026-02-31',
        followUpDate: true,
        jobLink: 'javascript:alert(1)',
      });
    assert.equal(invalidApp.status, 400);
    assert.ok(invalidApp.body.errors.company);
    assert.ok(invalidApp.body.errors.role);
    assert.ok(invalidApp.body.errors.dateApplied);
    assert.ok(invalidApp.body.errors.followUpDate);
    assert.ok(invalidApp.body.errors.jobLink);

    const badFollowUpQuery = await request(app)
      .get('/api/applications?followUp=invalid')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(badFollowUpQuery.status, 400);

    const badTaskQuery = await request(app)
      .get('/api/tasks?completed=yes')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(badTaskQuery.status, 400);
  });
});

describe('Job Applications CRUD, Kanban, Follow-ups, Analytics & Interview Prep', () => {
  it('blocks unauthenticated access to applications, resumes, and tasks', async () => {
    const [appsRes, resumesRes, tasksRes] = await Promise.all([
      request(app).get('/api/applications'),
      request(app).get('/api/resumes'),
      request(app).get('/api/tasks'),
    ]);
    assert.equal(appsRes.status, 401);
    assert.equal(resumesRes.status, 401);
    assert.equal(tasksRes.status, 401);
  });

  it('creates, searches, moves Kanban stages, tracks follow-ups, and computes analytics', async () => {
    const reg = await registerUser();
    const token = reg.body.token;

    const payloads = [
      {
        company: 'Frigga Cloud',
        role: 'Software Developer Intern',
        status: 'Interview',
        dateApplied: '2026-12-10',
        jobLink: 'https://friggacloud.com/careers',
        notes: 'MERN assessment round',
        followUpDate: '2020-01-01',
        followUpNote: 'Send thank-you email',
      },
      {
        company: 'Acme Systems',
        role: 'C++ Backend Engineer',
        status: 'Applied',
        dateApplied: '2026-12-11',
        followUpDate: '2099-01-01',
      },
      {
        company: 'Nova Labs',
        role: 'Frontend Developer',
        status: 'Offer',
        dateApplied: '2026-11-12',
      },
      {
        company: 'Pixel Works',
        role: 'Full Stack Intern',
        status: 'Rejected',
        dateApplied: '2026-12-09',
      },
    ];

    const createdIds = [];
    for (const item of payloads) {
      const createRes = await request(app)
        .post('/api/applications')
        .set('Authorization', `Bearer ${token}`)
        .send(item);
      assert.equal(createRes.status, 201);
      createdIds.push(createRes.body.application._id);
    }

    const listRes = await request(app)
      .get('/api/applications')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.applications.length, 4);
    assert.deepEqual(listRes.body.stats, {
      Total: 4,
      Applied: 1,
      Assessment: 0,
      Interview: 1,
      Offer: 1,
      Rejected: 1,
      overdueFollowUps: 1,
      upcomingFollowUps: 1,
    });

    // Overdue & upcoming follow-up filters + completion/reopen
    const overdueRes = await request(app)
      .get('/api/applications?followUp=overdue')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(overdueRes.status, 200);
    assert.equal(overdueRes.body.applications.length, 1);

    const upcomingRes = await request(app)
      .get('/api/applications?followUp=upcoming')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(upcomingRes.status, 200);
    assert.equal(upcomingRes.body.applications.length, 1);

    const completeFollowUpRes = await request(app)
      .patch(`/api/applications/${createdIds[0]}/follow-up`)
      .set('Authorization', `Bearer ${token}`)
      .send({ followUpCompleted: true });
    assert.equal(completeFollowUpRes.status, 200);
    assert.equal(completeFollowUpRes.body.stats.overdueFollowUps, 0);

    // Search with regex special characters ("C++")
    const searchRes = await request(app)
      .get('/api/applications?search=C%2B%2B')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.applications.length, 1);

    // Kanban stage move Applied -> Assessment, and invalid stage rejected
    const badMove = await request(app)
      .patch(`/api/applications/${createdIds[1]}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'UnknownStage' });
    assert.equal(badMove.status, 400);

    const moveRes = await request(app)
      .patch(`/api/applications/${createdIds[1]}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Assessment' });
    assert.equal(moveRes.status, 200);
    assert.equal(moveRes.body.application.status, 'Assessment');

    // Analytics endpoint
    const analyticsRes = await request(app)
      .get('/api/applications/analytics')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(analyticsRes.status, 200);
    assert.equal(analyticsRes.body.summary.totalApplications, 4);
    assert.equal(analyticsRes.body.summary.interviewConversionRate, 50);
    assert.equal(analyticsRes.body.summary.rejectionRate, 25);
    assert.equal(analyticsRes.body.summary.offerRate, 25);
    assert.equal(analyticsRes.body.monthlyTrends.length, 2);
    assert.equal(analyticsRes.body.companyStats.length, 4);
  });

  it('enforces interview prep limits, round notes editing, and preserves existing prep data', async () => {
    const reg = await registerUser();
    const token = reg.body.token;

    const appRes = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${token}`)
      .send({ company: 'Frigga Cloud', role: 'Software Developer Intern', status: 'Interview' });
    const appId = appRes.body.application._id;

    // Exceeding round limit (20) is rejected
    const tooManyRounds = Array.from({ length: 21 }, (_, idx) => ({
      title: `Round ${idx + 1}`,
      roundType: 'Technical',
      status: 'Scheduled',
    }));
    const roundsLimitRes = await request(app)
      .put(`/api/applications/${appId}/interview-prep`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rounds: tooManyRounds });
    assert.equal(roundsLimitRes.status, 400);
    assert.ok(roundsLimitRes.body.errors.rounds);

    // Exceeding question limit (50) is rejected
    const tooManyQuestions = Array.from({ length: 51 }, (_, idx) => ({
      question: `Question ${idx + 1}`,
    }));
    const qLimitRes = await request(app)
      .put(`/api/applications/${appId}/interview-prep`)
      .set('Authorization', `Bearer ${token}`)
      .send({ technicalQuestions: tooManyQuestions });
    assert.equal(qLimitRes.status, 400);
    assert.ok(qLimitRes.body.errors.technicalQuestions);

    // Invalid practiced boolean and invalid roundType rejected
    const invalidPrep = await request(app)
      .put(`/api/applications/${appId}/interview-prep`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        rounds: [{ title: 'R1', roundType: 'InvalidType' }],
        technicalQuestions: [{ question: 'Q1', practiced: 'true' }],
      });
    assert.equal(invalidPrep.status, 400);
    assert.ok(invalidPrep.body.errors.rounds);
    assert.ok(invalidPrep.body.errors.technicalQuestions);

    // Save initial prep with rounds & technical questions
    const saveRes = await request(app)
      .put(`/api/applications/${appId}/interview-prep`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        interviewDateTime: '2026-12-22T10:30:00.000Z',
        rounds: [
          {
            title: 'Technical Round 1',
            roundType: 'Technical',
            status: 'Scheduled',
            notes: 'Initial round notes',
          },
        ],
        technicalQuestions: [
          {
            question: 'How does Mongoose middleware work?',
            answer: 'Pre/post hooks run around document lifecycle events.',
            practiced: true,
          },
        ],
      });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.body.application.interviewPrep.rounds[0].notes, 'Initial round notes');

    // Partial update of only feedbackNotes preserves existing rounds and questions
    const partialRes = await request(app)
      .put(`/api/applications/${appId}/interview-prep`)
      .set('Authorization', `Bearer ${token}`)
      .send({ feedbackNotes: 'Updated feedback only' });
    assert.equal(partialRes.status, 200);
    assert.equal(partialRes.body.application.interviewPrep.feedbackNotes, 'Updated feedback only');
    assert.equal(partialRes.body.application.interviewPrep.rounds.length, 1);
    assert.equal(partialRes.body.application.interviewPrep.rounds[0].notes, 'Initial round notes');
    assert.equal(partialRes.body.application.interviewPrep.technicalQuestions.length, 1);
  });
});

describe('Resume Content Validation, Quota, Safe Replacement & Tasks', () => {
  it('validates actual file content, cleans up on failures, and enforces per-user quota', async () => {
    const reg = await registerUser();
    const token = reg.body.token;

    // Disguised .pdf containing executable/HTML content is rejected and cleaned from disk
    const fakePdfRes = await request(app)
      .post('/api/resumes')
      .set('Authorization', `Bearer ${token}`)
      .field('title', 'Spoofed PDF')
      .attach('file', Buffer.from('MZ\x90\x00fake-executable-bytes'), 'malware.pdf');
    assert.equal(fakePdfRes.status, 400);
    assert.match(fakePdfRes.body.message, /does not match a valid PDF/i);
    assert.equal(await countUploadedFiles(), 0);

    // Binary bytes disguised as .txt are rejected and cleaned up
    const fakeTxtRes = await request(app)
      .post('/api/resumes')
      .set('Authorization', `Bearer ${token}`)
      .field('title', 'Binary TXT')
      .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]), 'image.txt');
    assert.equal(fakeTxtRes.status, 400);
    assert.equal(await countUploadedFiles(), 0);

    // Missing title cleans up uploaded valid PDF
    const badMetaRes = await request(app)
      .post('/api/resumes')
      .set('Authorization', `Bearer ${token}`)
      .field('title', '')
      .attach('file', SAMPLE_PDF_BUFFER, 'valid.pdf');
    assert.equal(badMetaRes.status, 400);
    assert.equal(await countUploadedFiles(), 0);

    // Enforce small user quota and verify excess upload is rejected + cleaned up
    process.env.RESUME_STORAGE_QUOTA_BYTES = '80';
    const firstUpload = await request(app)
      .post('/api/resumes')
      .set('Authorization', `Bearer ${token}`)
      .field('title', 'First Resume')
      .attach('file', SAMPLE_PDF_BUFFER, 'first.pdf');
    assert.equal(firstUpload.status, 201);
    assert.equal(await countUploadedFiles(), 1);

    const overQuotaUpload = await request(app)
      .post('/api/resumes')
      .set('Authorization', `Bearer ${token}`)
      .field('title', 'Second Resume')
      .attach('file', SAMPLE_PDF_BUFFER, 'second.pdf');
    assert.equal(overQuotaUpload.status, 413);
    assert.equal(await countUploadedFiles(), 1);
  });

  it('never deletes existing resume file if replacement update fails, and deletes old file only after save succeeds', async () => {
    const reg = await registerUser();
    const token = reg.body.token;
    const otherReg = await registerUser({ name: 'Other', email: 'other@example.com' });
    const otherToken = otherReg.body.token;

    const uploadRes = await request(app)
      .post('/api/resumes')
      .set('Authorization', `Bearer ${token}`)
      .field('title', 'Backend MERN Resume')
      .field('versionTag', 'v1')
      .attach('file', SAMPLE_PDF_BUFFER, 'sindhu-v1.pdf');
    assert.equal(uploadRes.status, 201);
    const resumeId = uploadRes.body.resume._id;
    const originalStoredName = uploadRes.body.resume.storedFileName;

    // Attempt failed replacement with invalid PDF bytes
    const failedUpdate = await request(app)
      .put(`/api/resumes/${resumeId}`)
      .set('Authorization', `Bearer ${token}`)
      .field('title', 'Backend MERN Resume')
      .attach('file', Buffer.from('not-a-pdf'), 'bad-v2.pdf');
    assert.equal(failedUpdate.status, 400);

    // Original file still exists and downloads cleanly
    const dlOriginal = await request(app)
      .get(`/api/resumes/${resumeId}/download`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(dlOriginal.status, 200);
    assert.equal(await countUploadedFiles(), 1);

    // Another user cannot download or edit
    const dlOther = await request(app)
      .get(`/api/resumes/${resumeId}/download`)
      .set('Authorization', `Bearer ${otherToken}`);
    assert.equal(dlOther.status, 404);

    // Successful replacement swaps stored file and removes old file
    const v2Buffer = Buffer.from('%PDF-1.4\n% Updated version 2\n');
    const okUpdate = await request(app)
      .put(`/api/resumes/${resumeId}`)
      .set('Authorization', `Bearer ${token}`)
      .field('title', 'Backend MERN Resume Updated')
      .field('versionTag', 'v2')
      .attach('file', v2Buffer, 'sindhu-v2.pdf');
    assert.equal(okUpdate.status, 200);
    assert.equal(okUpdate.body.resume.title, 'Backend MERN Resume Updated');
    assert.equal(okUpdate.body.resume.versionTag, 'v2');
    assert.notEqual(okUpdate.body.resume.storedFileName, originalStoredName);
    assert.equal(await countUploadedFiles(), 1);

    // Link resume to application and verify tasks & cascade delete
    const appRes = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${token}`)
      .send({
        company: 'Frigga Cloud',
        role: 'Software Developer Intern',
        status: 'Interview',
        resume: resumeId,
      });
    assert.equal(appRes.status, 201);
    const appId = appRes.body.application._id;

    const taskCreate = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({
        application: appId,
        title: 'Complete Online Coding Test',
        category: 'Coding Test',
        dueDate: '2020-01-01',
      });
    assert.equal(taskCreate.status, 201);

    const delAppRes = await request(app)
      .delete(`/api/applications/${appId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(delAppRes.status, 200);

    const tasksAfterDelete = await request(app)
      .get('/api/tasks')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(tasksAfterDelete.body.tasks.length, 0);

    const delResumeRes = await request(app)
      .delete(`/api/resumes/${resumeId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(delResumeRes.status, 200);
    assert.equal(await countUploadedFiles(), 0);
  });

  it('strictly isolates applications per user', async () => {
    const userA = await registerUser({ name: 'User A', email: 'usera@example.com' });
    const userB = await registerUser({ name: 'User B', email: 'userb@example.com' });

    const createRes = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${userA.body.token}`)
      .send({ company: 'Private Corp', role: 'Engineer', status: 'Applied' });
    assert.equal(createRes.status, 201);
    const appId = createRes.body.application._id;

    const listB = await request(app)
      .get('/api/applications')
      .set('Authorization', `Bearer ${userB.body.token}`);
    assert.equal(listB.status, 200);
    assert.equal(listB.body.applications.length, 0);
    assert.equal(listB.body.stats.Total, 0);

    const putB = await request(app)
      .put(`/api/applications/${appId}`)
      .set('Authorization', `Bearer ${userB.body.token}`)
      .send({ status: 'Offer' });
    assert.equal(putB.status, 404);

    const delB = await request(app)
      .delete(`/api/applications/${appId}`)
      .set('Authorization', `Bearer ${userB.body.token}`);
    assert.equal(delB.status, 404);
  });
});
