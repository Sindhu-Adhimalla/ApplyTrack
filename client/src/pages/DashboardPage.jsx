import { useCallback, useEffect, useState } from 'react';
import { ApiError, applicationsApi, resumesApi } from '../api/client.js';
import Navbar from '../components/Navbar.jsx';
import StatusStats from '../components/StatusStats.jsx';
import FilterBar from '../components/FilterBar.jsx';
import FollowUpPanel from '../components/FollowUpPanel.jsx';
import ApplicationList from '../components/ApplicationList.jsx';
import KanbanBoard from '../components/KanbanBoard.jsx';
import AnalyticsView from '../components/AnalyticsView.jsx';
import ResumeManagerView from '../components/ResumeManagerView.jsx';
import TasksManagerView from '../components/TasksManagerView.jsx';
import ApplicationFormModal from '../components/ApplicationFormModal.jsx';
import ApplicationDetailModal from '../components/ApplicationDetailModal.jsx';
import DeleteConfirmModal from '../components/DeleteConfirmModal.jsx';

const EMPTY_STATS = {
  Total: 0,
  Applied: 0,
  Assessment: 0,
  Interview: 0,
  Offer: 0,
  Rejected: 0,
  overdueFollowUps: 0,
  upcomingFollowUps: 0,
};

const WORKSPACE_TABS = [
  { key: 'applications', label: 'Applications' },
  { key: 'kanban', label: 'Kanban Board' },
  { key: 'analytics', label: 'Analytics' },
  { key: 'resumes', label: 'Resumes' },
  { key: 'tasks', label: 'Tasks & Deadlines' },
];

export default function DashboardPage() {
  const [activeWorkspace, setActiveWorkspace] = useState('applications');

  const [applications, setApplications] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [actionError, setActionError] = useState('');
  const [bannerMessage, setBannerMessage] = useState('');

  // Resumes state (shared between ResumeManagerView and ApplicationFormModal)
  const [resumes, setResumes] = useState([]);
  const [resumeStorage, setResumeStorage] = useState(null);
  const [resumesLoading, setResumesLoading] = useState(false);
  const [resumesError, setResumesError] = useState('');

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [followUpFilter, setFollowUpFilter] = useState('');

  // Action states
  const [movingAppId, setMovingAppId] = useState(null);
  const [updatingFollowUpId, setUpdatingFollowUpId] = useState(null);
  const [analyticsRefreshToken, setAnalyticsRefreshToken] = useState(0);

  // Modal states
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formFieldErrors, setFormFieldErrors] = useState(null);

  const [viewingApp, setViewingApp] = useState(null);
  const [deletingApp, setDeletingApp] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchApplications = useCallback(
    async (signal) => {
      setLoading(true);
      setListError('');
      try {
        const effectiveStatus = activeWorkspace === 'kanban' ? 'All' : statusFilter;
        const effectiveFollowUp = activeWorkspace === 'kanban' ? '' : followUpFilter;
        const data = await applicationsApi.list(
          {
            search: debouncedSearch,
            status: effectiveStatus,
            followUp: effectiveFollowUp,
          },
          signal
        );
        setApplications(data.applications || []);
        setStats(data.stats || EMPTY_STATS);
      } catch (error) {
        if (error?.name === 'AbortError') return;
        setListError(error.message || 'Failed to load job applications.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [activeWorkspace, debouncedSearch, statusFilter, followUpFilter]
  );

  const fetchResumes = useCallback(async (signal) => {
    setResumesLoading(true);
    setResumesError('');
    try {
      const data = await resumesApi.list(signal);
      setResumes(data.resumes || []);
      setResumeStorage(data.storage || null);
    } catch (error) {
      if (error?.name === 'AbortError') return;
      setResumesError(error.message || 'Failed to load resumes.');
    } finally {
      if (!signal?.aborted) {
        setResumesLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchApplications(controller.signal);
    return () => controller.abort();
  }, [fetchApplications]);

  useEffect(() => {
    const controller = new AbortController();
    fetchResumes(controller.signal);
    return () => controller.abort();
  }, [fetchResumes]);

  function openCreateModal() {
    setEditingApp(null);
    setFormError('');
    setFormFieldErrors(null);
    setFormModalOpen(true);
  }

  function openEditModal(app) {
    setViewingApp(null);
    setEditingApp(app);
    setFormError('');
    setFormFieldErrors(null);
    setFormModalOpen(true);
  }

  function openDeleteModal(app) {
    setViewingApp(null);
    setDeleteError('');
    setDeletingApp(app);
  }

  async function refreshAllData() {
    await Promise.all([fetchApplications(), fetchResumes()]);
    setAnalyticsRefreshToken((n) => n + 1);
  }

  async function handleFormSubmit(payload) {
    setFormSubmitting(true);
    setFormError('');
    setActionError('');
    setFormFieldErrors(null);
    try {
      if (editingApp?._id) {
        const res = await applicationsApi.update(editingApp._id, payload);
        setBannerMessage(`Updated application for ${res.application.company}.`);
      } else {
        const res = await applicationsApi.create(payload);
        setBannerMessage(`Added application for ${res.application.company}.`);
      }
      setFormModalOpen(false);
      setEditingApp(null);
      await refreshAllData();
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
        if (error.errors) setFormFieldErrors(error.errors);
      } else {
        setFormError('Something went wrong while saving. Please try again.');
      }
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleConfirmDelete(id) {
    setDeleteLoading(true);
    setDeleteError('');
    setActionError('');
    try {
      const targetCompany = deletingApp?.company;
      await applicationsApi.remove(id);
      setDeletingApp(null);
      setBannerMessage(
        targetCompany ? `Deleted application for ${targetCompany}.` : 'Application deleted.'
      );
      await refreshAllData();
    } catch (error) {
      setDeleteError(error.message || 'Unable to delete application.');
    } finally {
      setDeleteLoading(false);
    }
  }

  async function handleMoveStage(appId, nextStatus) {
    setMovingAppId(appId);
    setActionError('');
    setBannerMessage('');
    try {
      const res = await applicationsApi.updateStatus(appId, nextStatus);
      setApplications((prev) =>
        prev.map((item) => (item._id === appId ? res.application : item))
      );
      if (res.stats) setStats(res.stats);
      setBannerMessage(res.message || `Updated status to ${nextStatus}.`);
      setAnalyticsRefreshToken((n) => n + 1);
    } catch (error) {
      setActionError(
        error?.message || 'Unable to move application stage. Please try again.'
      );
    } finally {
      setMovingAppId(null);
    }
  }

  async function handleCompleteFollowUp(appId, completed) {
    setUpdatingFollowUpId(appId);
    setActionError('');
    setBannerMessage('');
    try {
      const res = await applicationsApi.updateFollowUp(appId, { followUpCompleted: completed });
      setApplications((prev) =>
        prev.map((item) => (item._id === appId ? res.application : item))
      );
      if (viewingApp?._id === appId) {
        setViewingApp(res.application);
      }
      if (res.stats) setStats(res.stats);
      setBannerMessage(completed ? 'Follow-up reminder completed.' : 'Follow-up reminder reopened.');
      setAnalyticsRefreshToken((n) => n + 1);
    } catch (error) {
      setActionError(error?.message || 'Unable to update follow-up reminder.');
    } finally {
      setUpdatingFollowUpId(null);
    }
  }

  function handleApplicationUpdated(updatedApp) {
    setApplications((prev) =>
      prev.map((item) => (item._id === updatedApp._id ? updatedApp : item))
    );
    setViewingApp(updatedApp);
    setAnalyticsRefreshToken((n) => n + 1);
  }

  function handleClearFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('All');
    setFollowUpFilter('');
  }

  const hasActiveFilters =
    Boolean(debouncedSearch.trim()) || statusFilter !== 'All' || Boolean(followUpFilter);

  return (
    <div>
      <Navbar onAddClick={openCreateModal} />

      <main className="container dashboard-main">
        <div className="dashboard-header">
          <div>
            <h1>Application Dashboard</h1>
            <p>
              Track applications, Kanban stages, follow-ups, interview prep, resumes, and deadlines.
            </p>
          </div>
        </div>

        <nav className="workspace-tabs" aria-label="Workspace sections">
          {WORKSPACE_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`workspace-tab ${activeWorkspace === tab.key ? 'active' : ''}`}
              onClick={() => {
                setActionError('');
                setActiveWorkspace(tab.key);
              }}
            >
              <span>{tab.label}</span>
              {tab.key === 'applications' && stats.overdueFollowUps > 0 && (
                <span className="tab-badge" title="Overdue follow-ups">
                  {stats.overdueFollowUps}
                </span>
              )}
            </button>
          ))}
        </nav>

        {actionError && (
          <div className="alert alert-error" role="alert">
            <span>{actionError}</span>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setActionError('')}
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        {bannerMessage && (
          <div className="alert alert-success" role="status">
            <span>{bannerMessage}</span>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setBannerMessage('')}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        )}

        {(activeWorkspace === 'applications' || activeWorkspace === 'kanban') && (
          <StatusStats
            stats={stats}
            activeStatus={activeWorkspace === 'kanban' ? 'All' : statusFilter}
            onSelectStatus={(nextStatus) => {
              setStatusFilter(nextStatus);
              if (activeWorkspace !== 'applications') {
                setActiveWorkspace('applications');
              }
            }}
          />
        )}

        {activeWorkspace === 'applications' && (
          <>
            <FollowUpPanel
              applications={applications}
              followUpFilter={followUpFilter}
              onChangeFollowUpFilter={setFollowUpFilter}
              onCompleteToggle={handleCompleteFollowUp}
              onViewApplication={setViewingApp}
              updatingId={updatingFollowUpId}
            />

            <FilterBar
              search={searchInput}
              onSearchChange={setSearchInput}
              statusFilter={statusFilter}
              onStatusChange={setStatusFilter}
            />

            <ApplicationList
              applications={applications}
              loading={loading}
              error={listError}
              hasActiveFilters={hasActiveFilters}
              onRetry={() => fetchApplications()}
              onClearFilters={handleClearFilters}
              onAddNew={openCreateModal}
              onView={setViewingApp}
              onEdit={openEditModal}
              onDelete={openDeleteModal}
              onCompleteFollowUp={handleCompleteFollowUp}
              updatingFollowUpId={updatingFollowUpId}
            />
          </>
        )}

        {activeWorkspace === 'kanban' && (
          <>
            <FilterBar
              search={searchInput}
              onSearchChange={setSearchInput}
              statusFilter="All"
              onStatusChange={(nextStatus) => {
                setStatusFilter(nextStatus);
                if (nextStatus !== 'All') setActiveWorkspace('applications');
              }}
            />
            {loading ? (
              <div className="panel state-box" role="status">
                <div className="spinner" />
                <p>Loading Kanban board...</p>
              </div>
            ) : listError ? (
              <div className="panel state-box" role="alert">
                <h3>Unable to load Kanban board</h3>
                <p>{listError}</p>
                <button type="button" className="btn btn-primary" onClick={() => fetchApplications()}>
                  Try Again
                </button>
              </div>
            ) : (
              <KanbanBoard
                applications={applications}
                onMoveStage={handleMoveStage}
                onViewApplication={setViewingApp}
                movingId={movingAppId}
              />
            )}
          </>
        )}

        {activeWorkspace === 'analytics' && (
          <AnalyticsView refreshToken={analyticsRefreshToken} />
        )}

        {activeWorkspace === 'resumes' && (
          <ResumeManagerView
            resumes={resumes}
            storage={resumeStorage}
            loading={resumesLoading}
            error={resumesError}
            onRefresh={refreshAllData}
          />
        )}

        {activeWorkspace === 'tasks' && (
          <TasksManagerView
            applications={applications}
            onTasksChanged={() => setAnalyticsRefreshToken((n) => n + 1)}
          />
        )}
      </main>

      <ApplicationFormModal
        isOpen={formModalOpen}
        initialData={editingApp}
        resumes={resumes}
        submitting={formSubmitting}
        serverError={formError}
        serverFieldErrors={formFieldErrors}
        onClose={() => {
          if (!formSubmitting) setFormModalOpen(false);
        }}
        onSubmit={handleFormSubmit}
      />

      <ApplicationDetailModal
        application={viewingApp}
        onClose={() => setViewingApp(null)}
        onEdit={openEditModal}
        onDelete={openDeleteModal}
        onApplicationUpdated={handleApplicationUpdated}
        onCompleteFollowUp={handleCompleteFollowUp}
      />

      <DeleteConfirmModal
        application={deletingApp}
        deleting={deleteLoading}
        error={deleteError}
        onCancel={() => {
          if (!deleteLoading) setDeletingApp(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
