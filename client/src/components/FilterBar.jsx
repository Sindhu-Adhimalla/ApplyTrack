import { STATUS_OPTIONS } from '../utils/applications.js';

export default function FilterBar({ search, onSearchChange, statusFilter, onStatusChange }) {
  return (
    <div className="filter-bar">
      <div className="search-box">
        <label htmlFor="application-search" className="sr-only" style={{ position: 'absolute', left: '-9999px' }}>
          Search by company or role
        </label>
        <input
          id="application-search"
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search by company or role..."
          aria-label="Search by company or role"
        />
        {search && (
          <button
            type="button"
            className="search-clear"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
          >
            ×
          </button>
        )}
      </div>

      <div className="status-pills" role="group" aria-label="Filter by status">
        {STATUS_OPTIONS.map((status) => (
          <button
            key={status}
            type="button"
            className={`pill-btn ${statusFilter === status ? 'active' : ''}`}
            onClick={() => onStatusChange(status)}
            aria-pressed={statusFilter === status}
          >
            {status}
          </button>
        ))}
      </div>
    </div>
  );
}
