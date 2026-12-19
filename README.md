# ApplyTrack – Job Application Tracker

A full-stack **MERN** (**MongoDB, Express.js, React, Node.js**) job application management portal that helps job seekers organize applications, track stages on a Kanban board, manage follow-up reminders, store resume versions, prepare for interviews, track assessment deadlines, and analyze their job search performance.

---

## Project Overview & Problem Statement

During a job or internship search, tracking applications across spreadsheets or scattered notes makes it easy to lose job posting links, miss follow-ups, forget online assessment deadlines, or lose track of which resume version was sent to each company.

**ApplyTrack** solves this by providing a private, JWT-authenticated workspace where each user can manage every stage of their job applications in one structured portal.

---

## Key Features

> All features listed below are verified directly against the current source code in `server/` and `client/`.

- **User Registration, Login & Logout**
  - Account registration and login backed by MongoDB (`User` model).
  - Password hashing using `bcryptjs` (`pre('save')` hook with salt rounds = 10).
  - Signed JWT authentication (`jsonwebtoken`) stored on the client and validated via `Authorization: Bearer <token>`.
  - Per-token revocation on logout (`RevokedToken` collection with TTL index on `expiresAt`) so logging out invalidates that token without breaking other active sessions.
  - Fixed-window rate limiting on `/api/auth/register` and `/api/auth/login` (`429 Too Many Requests`).
- **Job Application CRUD & User-Specific Data Isolation**
  - Add, view, edit, and delete job applications (`company`, `role`, `status`, `dateApplied`, `jobLink`, `notes`, `followUpDate`, `followUpNote`, `resume`).
  - Every query, update, and deletion scopes strictly to `req.user._id`.
- **Application Status Tracking & Kanban Board**
  - Track applications across **5 stages**: `Applied`, `Assessment`, `Interview`, `Offer`, and `Rejected`.
  - Switch between the **Applications** table view and the **Kanban Board** view (drag-and-drop cards or stage dropdowns powered by `PATCH /api/applications/:id/status`).
- **Search & Filtering**
  - Debounced, case-insensitive search by **company** or **role** (with regex escaping).
  - Filter by application **status** (`All`, `Applied`, `Assessment`, `Interview`, `Offer`, `Rejected`) and follow-up state (`overdue`, `upcoming`).
- **Dashboard Statistics & Analytics**
  - Live status count cards (`Total`, `Applied`, `Assessment`, `Interview`, `Offer`, `Rejected`) on the main dashboard.
  - **Analytics** tab (`GET /api/applications/analytics`) showing:
    - Total applications, **Interview Conversion Rate**, **Rejection Rate**, and **Offer Rate**.
    - **Monthly Application Trends**, **Company-wise Application Statistics**, and **Resume Performance**.
- **Smart Follow-Up Reminders (In-App)**
  - Set validated follow-up dates and notes on any application.
  - View **Overdue**, **Upcoming**, and **Completed** reminder counts and cards on the dashboard.
  - **Mark Completed** and **Reopen Reminder** actions (`PATCH /api/applications/:id/follow-up`).
  - *Note:* Reminders are displayed inside the application dashboard; email and push notifications are not implemented.
- **Interview Preparation Tracker**
  - Per-application **Interview Prep** tab (`PUT /api/applications/:id/interview-prep`) for next interview date/time, interview rounds (with editable round notes and status), technical & HR Q&A checklists, and reflection feedback notes.
- **Resume Version Management**
  - Upload resume files (`PDF`, `DOC`, `DOCX`, `TXT`, up to 5 MB per file, validated by file content magic bytes, with configurable per-user quota via `RESUME_STORAGE_QUOTA_BYTES`) and/or save external resume links.
  - Edit resume metadata or replace uploaded files safely, download files securely, and track which companies/applications used each resume.
- **Application Task & Deadline Management**
  - Create, filter, toggle, and delete tasks per application (`Online Assessment`, `Coding Test`, `Document Submission`, `Preparation`, `Other`) with overdue deadline indicators.

---

## Technology Stack

> **Verified Stack Note:** The frontend uses **custom CSS** (`client/src/index.css`) and the native browser **Fetch API** (`client/src/api/client.js`) rather than Tailwind CSS or Axios.

- **Frontend:** React 18, Vite 5, React Router DOM 6, Custom CSS, Fetch API
- **Backend:** Node.js, Express.js, Multer, Helmet, CORS, dotenv, bcryptjs, jsonwebtoken
- **Database:** MongoDB, Mongoose ODM (with `mongodb-memory-server` available for tests and optional local in-memory dev mode)
- **Testing:** Node.js built-in test runner (`node --test`), Supertest, Vitest, React Testing Library, jsdom

---
## Application Architecture
<img width="402" height="600" alt="image" src="https://github.com/user-attachments/assets/27f529d5-9a22-4896-b639-9e68504bd735" />


## Project Folder Structure

```text
job-application-portal/
├── .gitignore                      # Excludes node_modules, dist, .env*, uploads, caches
├── package.json                    # Root helper scripts for client & server
├── README.md
├── server/
│   ├── .env.example                # Non-secret backend environment variable template
│   ├── package.json
│   ├── src/
│   │   ├── app.js                  # Express app, CORS allowlist, Helmet & routes
│   │   ├── server.js               # Server entry point, MongoDB / in-memory DB & shutdown
│   │   ├── config/
│   │   │   └── db.js               # Mongoose connect/disconnect helpers
│   │   ├── controllers/
│   │   │   ├── applicationController.js
│   │   │   ├── authController.js
│   │   │   ├── resumeController.js
│   │   │   └── taskController.js
│   │   ├── middleware/
│   │   │   ├── auth.js             # Bearer JWT & RevokedToken verification
│   │   │   ├── errorHandler.js     # AppError, asyncHandler & centralized error handler
│   │   │   ├── rateLimiter.js      # In-memory rate limiting for login & register
│   │   │   └── upload.js           # Multer disk storage, magic-byte check & quota helpers
│   │   ├── models/
│   │   │   ├── Application.js
│   │   │   ├── Resume.js
│   │   │   ├── RevokedToken.js
│   │   │   ├── Task.js
│   │   │   └── User.js
│   │   ├── routes/
│   │   │   ├── applicationRoutes.js
│   │   │   ├── authRoutes.js
│   │   │   ├── resumeRoutes.js
│   │   │   └── taskRoutes.js
│   │   └── utils/
│   │       └── validators.js       # Strict boolean, date, URL, and payload validators
│   └── tests/
│       └── api.test.js             # Backend integration tests
└── client/
    ├── .env.example                # Non-secret frontend environment variable template
    ├── index.html
    ├── package.json
    ├── vite.config.js              # Dev proxy (/api -> http://localhost:5000) & Vitest config
    └── src/
        ├── App.jsx                 # App routes (/login, /register, /)
        ├── main.jsx
        ├── index.css
        ├── api/
        │   └── client.js           # Fetch API wrapper with auth header & error handling
        ├── context/
        │   └── AuthContext.jsx
        ├── utils/
        │   └── applications.js     # Date formatting, follow-up state & form validation
        ├── components/
        │   ├── AnalyticsView.jsx
        │   ├── ApplicationDetailModal.jsx
        │   ├── ApplicationFormModal.jsx
        │   ├── ApplicationList.jsx
        │   ├── DeleteConfirmModal.jsx
        │   ├── FilterBar.jsx
        │   ├── FollowUpPanel.jsx
        │   ├── KanbanBoard.jsx
        │   ├── Navbar.jsx
        │   ├── ProtectedRoute.jsx
        │   ├── ResumeManagerView.jsx
        │   ├── StatusStats.jsx
        │   └── TasksManagerView.jsx
        ├── pages/
        │   ├── DashboardPage.jsx
        │   ├── LoginPage.jsx
        │   └── RegisterPage.jsx
        └── tests/
            ├── setup.js
            └── app.test.jsx        # Frontend component & workflow tests
```

---

## Prerequisites & Installation

### Prerequisites

- **Node.js** (v18+ recommended; tested on v24.15.0)
- **npm** (v9+)
- **MongoDB** (local MongoDB Community Server, MongoDB Atlas URI, or `USE_IN_MEMORY_DB=true` for temporary in-memory testing)

### 1. Clone the repository

```bash
git clone <your-github-repository-url>
cd job-application-portal
```

### 2. Install dependencies

From the root directory:

```bash
npm run install:all
```

Or install each workspace individually:

```bash
npm install --prefix server
npm install --prefix client
```

---

## Environment Variable Configuration

Never commit real `.env` files or secrets. Copy the `.env.example` templates before running locally.

### Backend (`server/.env.example`)

```bash
cp server/.env.example server/.env
```

Variables in `server/.env.example`:

| Variable | Description | Example / Default |
| --- | --- | --- |
| `PORT` | Express server port | `5000` |
| `MONGO_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/job_application_portal` |
| `USE_IN_MEMORY_DB` | Optional `true` to use `mongodb-memory-server` locally | `# USE_IN_MEMORY_DB=true` |
| `JWT_SECRET` | Secret key used to sign/verify JWTs | `replace_with_a_long_random_secret_key` |
| `JWT_EXPIRES_IN` | JWT expiration window | `7d` |
| `CLIENT_ORIGIN` | Comma-separated allowed CORS origins | `http://localhost:5173` |
| `RESUME_STORAGE_QUOTA_BYTES` | Per-user total resume storage limit in bytes | `26214400` (25 MB) |

### Frontend (`client/.env.example`)

```bash
cp client/.env.example client/.env
```

| Variable | Description | Default |
| --- | --- | --- |
| `VITE_API_URL` | Base API path (proxied by Vite in dev) | `/api` |

---

## Running the Application Locally

Run the backend and frontend in separate terminals from the project root:

**Terminal 1 — Backend API (`http://localhost:5000`):**
```bash
npm run dev:server
```
*(Or `npm start --prefix server` for production start without `nodemon`.)*

**Terminal 2 — Frontend React App (`http://localhost:5173`):**
```bash
npm run dev:client
```

Open `http://localhost:5173` in your browser to register an account and use the portal.

### Testing & Production Build

- **Run backend tests:** `npm run test:server`
- **Run frontend tests:** `npm run test:client`
- **Build frontend for production:** `npm run build`

---

## API Endpoint Documentation

### Authentication (`/api/auth` & `/api/health`)

| Method | Endpoint | Auth Required | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | Service health check |
| `POST` | `/api/auth/register` | No (Rate-limited) | Register user (`name`, `email`, `password`) and return JWT |
| `POST` | `/api/auth/login` | No (Rate-limited) | Authenticate user (`email`, `password`) and return JWT |
| `POST` | `/api/auth/logout` | Optional Bearer JWT | Revoke presented JWT (if sent) and confirm logout |
| `GET` | `/api/auth/me` | Bearer JWT | Return current authenticated user profile |

### Job Applications (`/api/applications`)

All `/api/applications` routes require `Authorization: Bearer <token>`.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/applications` | List user's applications (`?search=&status=&followUp=`) + status/follow-up counts |
| `GET` | `/api/applications/stats` | Get status and follow-up counts for the current user |
| `GET` | `/api/applications/analytics` | Get conversion/rejection/offer rates, monthly trends, company & resume stats |
| `POST` | `/api/applications` | Create a new job application |
| `GET` | `/api/applications/:id` | Get a single application belonging to the user |
| `PUT` | `/api/applications/:id` | Update application fields |
| `PATCH` | `/api/applications/:id/status` | Move application between Kanban stages (`Applied`, `Assessment`, `Interview`, `Offer`, `Rejected`) |
| `PATCH` | `/api/applications/:id/follow-up` | Set follow-up date/note or mark completed/reopened (`followUpCompleted`: boolean) |
| `PUT` | `/api/applications/:id/interview-prep` | Save interview date/time, rounds, technical/HR questions & feedback notes |
| `DELETE` | `/api/applications/:id` | Delete application and its linked tasks |

### Resumes & Tasks (`/api/resumes`, `/api/tasks`)

All routes require `Authorization: Bearer <token>`.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/resumes` | List user's resumes, storage usage/quota, and linked companies |
| `POST` | `/api/resumes` | Upload resume file (`multipart/form-data`, max 5 MB) and/or external link |
| `PUT` | `/api/resumes/:id` | Update resume metadata, link, or replace uploaded file |
| `GET` | `/api/resumes/:id/download` | Download uploaded resume file owned by the user |
| `DELETE` | `/api/resumes/:id` | Delete resume, remove stored file, and unlink from applications |
| `GET` | `/api/tasks` | List user's tasks (`?applicationId=&completed=&category=`) + summary |
| `POST` | `/api/tasks` | Create a task/deadline linked to an application |
| `PUT` | `/api/tasks/:id` | Update task details |
| `PATCH` | `/api/tasks/:id/toggle` | Toggle task completion status |
| `DELETE` | `/api/tasks/:id` | Delete task |

---

## Application Screenshots

## Application Screenshots

### 1. Login & Registration

| Login Page | Registration Page |
|:---:|:---:|
| <img src="https://github.com/user-attachments/assets/103e4525-2287-4af9-b708-e264939e64ee" width="100%" alt="Login Page" /> | <img src="https://github.com/user-attachments/assets/d51cf2cf-48a1-45fa-b3cc-1009fca9e8d1" width="100%" alt="Registration Page" /> |

### 2. Dashboard & Follow-Up Reminders

<img src="https://github.com/user-attachments/assets/af210c2a-28f0-443e-afbd-92577c473913" width="100%" alt="Dashboard and Follow-Up Reminders" />

### 3. Kanban Application Board

<img src="https://github.com/user-attachments/assets/3aab8793-0bfe-42d6-8735-1cbc23dca43d" width="100%" alt="Kanban Application Board" />

### 4. Application Analytics

<img src="https://github.com/user-attachments/assets/a5414617-aea0-4a75-b519-b66eb6e33e41" width="100%" alt="Application Analytics" />

### 5. Interview Preparation & Resume Manager

<img src="https://github.com/user-attachments/assets/824b21ae-46bc-4907-8291-e50f0257bfd1" width="100%" alt="Interview Preparation and Resume Manager" />


---
## Testing and Known Limitations

### Testing
- Backend API integration tests using Supertest.
- Frontend component tests using Vitest and React Testing Library.
- Authentication and application workflow validation.
- Input validation and error-handling checks.

### Known Limitations
- Follow-up reminders are currently in-app only.
- Resume files use local server storage.
- Rate limiting uses an in-memory store.
- Large application histories may require server-side pagination.
## Security Considerations

- **Password Hashing:** User passwords are never returned in API responses (`select: false`) and are hashed with `bcryptjs` before saving to MongoDB.
- **JWT & Token Revocation:** Authenticated routes verify signed JWTs and check a MongoDB TTL-indexed `RevokedToken` collection on logout without breaking other active sessions.
- **Rate Limiting:** Fixed-window rate limiting protects `/api/auth/login` and `/api/auth/register` against brute-force attempts.
- **CORS Allowlist:** Production mode rejects arbitrary origins unless explicitly configured via `CLIENT_ORIGIN`.
- **Strict Validation & Safe File Uploads:** Payloads validate strict primitive types, booleans, calendar dates, and HTTP/HTTPS URLs. Uploaded resume files are verified by actual file magic bytes/content, restricted to 5 MB per file and a per-user storage quota, and cleaned up safely on errors.
- **User Data Isolation:** Every database query and file download verifies `user: req.user._id`.

---
## Code0 Development Experience

Code0 was used as an AI-assisted development and code review tool during the development of ApplyTrack. It helped analyze the project structure, review implementation details, identify potential inconsistencies, and suggest improvements.

### Development Activities Performed Using Code0

**1. Project Structure Analysis**
- Used Code0 to inspect the project workspace and understand the frontend and backend organization.
- Reviewed the relationship between React components, Express routes, controllers, and database models.
- Used its analysis to understand the overall application structure.

**2. Authentication and Validation Review**
- Reviewed the user registration and login implementation.
- Examined password hashing, JWT authentication, and frontend/backend validation consistency.
- Identified a password length validation mismatch between the frontend and backend.

**3. API Configuration Review**
- Used Code0 to inspect the frontend API client configuration.
- Identified the hardcoded localhost API URL as a potential deployment and configuration issue.
- Reviewed the suggestion to use environment variables for API configuration.

**4. Code Quality and Error Handling Review**
- Used Code0 to analyze implementation patterns and identify potential improvements.
- Reviewed validation logic, error handling, and maintainability considerations.
- Considered its suggestions while refining the application.

**5. Code Review and Improvement Suggestions**
- Used Code0 to review existing code and understand possible improvements.
- Examined the recommendations and determined which changes were appropriate for the project.
- Used the review process to improve code consistency and development practices.

### Overall Experience

Using Code0 provided an additional perspective during development. It helped identify inconsistencies, understand existing code, and review implementation decisions. It was particularly useful for examining authentication validation and API configuration.

Code0 was used as an assistant for code analysis and improvement suggestions, while implementation decisions and verification remained part of the development process.

## Future Improvements

- Email or browser push notifications for upcoming follow-up reminders and assessment deadlines.
- Server-side pagination and sorting options on `GET /api/applications` for very large application histories.
- Shared Redis store for auth rate limiting across multi-instance production deployments.
- Cloud object storage (such as AWS S3 or Google Cloud Storage) for resume files instead of local disk.
- CSV/JSON export of application history and analytics reports.

---

## Author & Project Information

- **Project Name:** ApplyTrack – Job Application Tracker
- **Author:** Adhimalla Sindhu
- **Purpose:** Full-Stack MERN Software Developer Intern Assessment Project
