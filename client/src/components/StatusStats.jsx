const STAT_CARDS = [
  { key: 'Total', label: 'Total', filterValue: 'All' },
  { key: 'Applied', label: 'Applied', filterValue: 'Applied' },
  { key: 'Assessment', label: 'Assessment', filterValue: 'Assessment' },
  { key: 'Interview', label: 'Interview', filterValue: 'Interview' },
  { key: 'Offer', label: 'Offer', filterValue: 'Offer' },
  { key: 'Rejected', label: 'Rejected', filterValue: 'Rejected' },
];

export default function StatusStats({ stats, activeStatus, onSelectStatus }) {
  return (
    <section className="stats-grid" aria-label="Application status counts">
      {STAT_CARDS.map((card) => {
        const count = stats?.[card.key] ?? 0;
        const isActive = activeStatus === card.filterValue;
        return (
          <button
            key={card.key}
            type="button"
            className={`stat-card stat-card--${card.key} ${isActive ? 'active' : ''}`}
            onClick={() => onSelectStatus(card.filterValue)}
            aria-pressed={isActive}
          >
            <div className="stat-label">{card.label}</div>
            <div className="stat-value" data-testid={`stat-count-${card.key}`}>
              {count}
            </div>
          </button>
        );
      })}
    </section>
  );
}
