import { useCallback, useEffect, useState } from 'react';
import { applicationsApi } from '../api/client.js';

export default function AnalyticsView({ refreshToken }) {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const data = await applicationsApi.analytics(signal);
      setAnalytics(data);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setError(err.message || 'Failed to load application analytics.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadAnalytics(controller.signal);
    return () => controller.abort();
  }, [loadAnalytics, refreshToken]);

  if (loading) {
    return (
      <div className="panel state-box" role="status">
        <div className="spinner" />
        <p>Calculating your application analytics...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel state-box" role="alert">
        <h3>Unable to load analytics</h3>
        <p>{error}</p>
        <button type="button" className="btn btn-primary" onClick={() => loadAnalytics()}>
          Try Again
        </button>
      </div>
    );
  }

  const summary = analytics?.summary || {};
  const monthlyTrends = analytics?.monthlyTrends || [];
  const companyStats = analytics?.companyStats || [];
  const resumeStats = analytics?.resumeStats || [];
  const maxMonthCount = Math.max(1, ...monthlyTrends.map((m) => m.count));

  return (
    <section aria-label="Application analytics" className="form-stack">
      <div className="analytics-grid">
        <div className="stat-card">
          <div className="stat-label">Total Applications</div>
          <div className="stat-value" data-testid="analytics-total">
            {summary.totalApplications ?? 0}
          </div>
        </div>
        <div className="stat-card stat-card--Interview">
          <div className="stat-label">Interview Conversion</div>
          <div className="stat-value" data-testid="analytics-interview-rate">
            {summary.interviewConversionRate ?? 0}%
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Reached Interview or Offer
          </div>
        </div>
        <div className="stat-card stat-card--Rejected">
          <div className="stat-label">Rejection Rate</div>
          <div className="stat-value" data-testid="analytics-rejection-rate">
            {summary.rejectionRate ?? 0}%
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            {summary.byStatus?.Rejected ?? 0} rejected
          </div>
        </div>
        <div className="stat-card stat-card--Offer">
          <div className="stat-label">Offer Rate</div>
          <div className="stat-value" data-testid="analytics-offer-rate">
            {summary.offerRate ?? 0}%
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            {summary.byStatus?.Offer ?? 0} offers received
          </div>
        </div>
      </div>

      <div className="analytics-section-grid">
        <div className="analytics-card">
          <h3>Monthly Application Trends</h3>
          {monthlyTrends.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>
              Add applications to see monthly activity trends.
            </p>
          ) : (
            <div className="trend-bars">
              {monthlyTrends.map((row) => (
                <div key={row.month} className="trend-row">
                  <span style={{ fontWeight: 600 }}>{row.label}</span>
                  <div className="trend-bar-track" title={`${row.count} applications`}>
                    <div
                      className="trend-bar-fill"
                      style={{ width: `${Math.round((row.count / maxMonthCount) * 100)}%` }}
                    />
                  </div>
                  <span style={{ textAlign: 'right', color: 'var(--text-muted)' }}>
                    {row.count} ({row.interviews} int)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="analytics-card">
          <h3>Resume Performance</h3>
          {resumeStats.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>
              Associate a resume version with your applications to track response rates.
            </p>
          ) : (
            <div className="table-wrapper">
              <table className="app-table">
                <thead>
                  <tr>
                    <th>Resume</th>
                    <th>Sent</th>
                    <th>Interviews / Offers</th>
                  </tr>
                </thead>
                <tbody>
                  {resumeStats.map((item) => (
                    <tr key={item.resumeId}>
                      <td>
                        <strong>{item.title}</strong> ({item.versionTag})
                      </td>
                      <td>{item.applicationsCount}</td>
                      <td>{item.interviewOrOfferCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="analytics-card">
        <h3>Company-wise Application Statistics</h3>
        {companyStats.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No company data available yet.</p>
        ) : (
          <div className="table-wrapper">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Total</th>
                  <th>Applied</th>
                  <th>Assessment</th>
                  <th>Interview</th>
                  <th>Offer</th>
                  <th>Rejected</th>
                </tr>
              </thead>
              <tbody>
                {companyStats.map((row) => (
                  <tr key={row.company}>
                    <td className="company-cell">{row.company}</td>
                    <td>
                      <strong>{row.total}</strong>
                    </td>
                    <td>{row.Applied}</td>
                    <td>{row.Assessment}</td>
                    <td>{row.Interview}</td>
                    <td>{row.Offer}</td>
                    <td>{row.Rejected}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
