import { escapeHtml, iconSvg } from '../icons.js';
import { downloadScreeningPdf } from '../mediaUtils.js';

// Filter records by risk level, class, and search
export function createDashboardController({ onViewReport, onDeleteReport, onStartNew }) {
  let riskFilter = 'ALL';
  let classFilter = 'ALL';
  let searchQuery = '';

  function render(container, screenings) {
    // Collect unique class names for dropdown filter
    const classes = ['ALL', ...Array.from(new Set(screenings.map((s) => s.classSection))).sort()];
    const filtered = screenings.filter((item) => {
      if (riskFilter !== 'ALL' && item.riskLevel !== riskFilter) return false;
      if (classFilter !== 'ALL' && item.classSection !== classFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.childName.toLowerCase().includes(q) ||
          item.studentCode.toLowerCase().includes(q) ||
          item.grade.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const counts = {
      total: screenings.length,
      high: screenings.filter((s) => s.riskLevel === 'HIGH').length,
      moderate: screenings.filter((s) => s.riskLevel === 'MODERATE').length,
      low: screenings.filter((s) => s.riskLevel === 'LOW').length,
    };

    const badgeClass = (risk) =>
      risk === 'HIGH' ? 'badge-rose' : risk === 'MODERATE' ? 'badge-amber' : 'badge-teal';

    container.innerHTML = `
      <div class="page-section" style="gap:1.25rem;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:1rem;">
          <div>
            <h1 class="font-display" style="font-size:1.5rem;font-weight:700;">Teacher &amp; School Screening Dashboard</h1>
            <p class="muted-sm">Class overview of flagged screening indicators. Share plain-language PDF reports with families or special educators.</p>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
            <button type="button" class="btn btn-outline btn-sm" id="dash-export-csv">${iconSvg('download')} <span>Export CSV</span></button>
            <button type="button" class="btn btn-primary btn-sm" id="dash-new-screen">${iconSvg('plus')} <span>Screen Student</span></button>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;border-radius:0.85rem;background:var(--lime-100);padding:0.75rem 1rem;font-size:0.75rem;color:#111111;">
          <span style="display:inline-flex;align-items:center;gap:0.45rem;font-weight:700;">${iconSvg('lock')} Scores-only database: zero raw handwriting photos or voice recordings are stored here.</span>
          <span class="font-mono">Raw media stored: 0 bytes</span>
        </div>

        <div class="grid-4">
          <div class="card" style="padding:1rem;">
            <span class="muted-xs font-mono" style="font-weight:700;">TOTAL SCREENED</span>
            <div class="font-mono" style="font-size:1.65rem;font-weight:700;margin-top:0.2rem;">${counts.total}</div>
          </div>
          <div class="card" style="padding:1rem;background:var(--coral-100);">
            <span class="muted-xs font-mono" style="font-weight:700;color:#111111;">ELEVATED (HIGH)</span>
            <div class="font-mono" style="font-size:1.65rem;font-weight:700;color:#111111;margin-top:0.2rem;">${counts.high}</div>
          </div>
          <div class="card" style="padding:1rem;background:var(--amber-100);">
            <span class="muted-xs font-mono" style="font-weight:700;color:#111111;">MODERATE</span>
            <div class="font-mono" style="font-size:1.65rem;font-weight:700;color:#111111;margin-top:0.2rem;">${counts.moderate}</div>
          </div>
          <div class="card" style="padding:1rem;background:var(--lime-100);">
            <span class="muted-xs font-mono" style="font-weight:700;color:#111111;">LOW INDICATORS</span>
            <div class="font-mono" style="font-size:1.65rem;font-weight:700;color:#111111;margin-top:0.2rem;">${counts.low}</div>
          </div>
        </div>

        <div class="card" style="padding:1rem;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.75rem;">
          <div style="display:flex;flex-wrap:wrap;gap:0.35rem;">
            ${['ALL', 'HIGH', 'MODERATE', 'LOW']
              .map(
                (lvl) => `<button type="button" data-risk="${lvl}" class="btn btn-sm ${
                  riskFilter === lvl ? 'btn-primary' : 'btn-outline'
                }">${lvl === 'ALL' ? 'All Cases' : lvl}</button>`
              )
              .join('')}
          </div>
          <div class="dash-filter-controls">
            <select id="dash-class-filter" class="select dash-class-select">
              ${classes
                .map(
                  (c) => `<option value="${escapeHtml(c)}" ${c === classFilter ? 'selected' : ''}>${
                    c === 'ALL' ? 'All Classes' : `Class ${escapeHtml(c)}`
                  }</option>`
                )
                .join('')}
            </select>
            <input id="dash-search" type="search" value="${escapeHtml(searchQuery)}" placeholder="Search student or ID..." class="input dash-search-input" />
          </div>
        </div>

        <div class="card dash-table-card">
          <div class="table-wrap dash-desktop-table">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Grade / Class</th>
                  <th>Signals Flagged</th>
                  <th>Score</th>
                  <th>Indicator</th>
                  <th style="text-align:right;">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${
                  filtered.length === 0
                    ? `<tr><td colspan="6" style="text-align:center;padding:2.5rem;color:var(--ink-500);">No screening records match the current filters.</td></tr>`
                    : filtered
                        .map(
                          (item) => `
                          <tr>
                            <td>
                              <div style="font-weight:700;">${escapeHtml(item.childName)}</div>
                              <div class="font-mono muted-xs">${escapeHtml(item.studentCode)} · Age ${item.ageYears}</div>
                            </td>
                            <td style="font-size:0.75rem;">
                              <div style="font-weight:600;">${escapeHtml(item.grade)}</div>
                              <div class="muted-xs">Sec ${escapeHtml(item.classSection)}</div>
                            </td>
                            <td style="font-size:0.75rem;">
                              <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                                <span class="badge badge-teal">HW: ${item.handwritingFlagCount}/3</span>
                                <span class="badge badge-sky">Voice: ${item.audioFlagCount}/3</span>
                              </div>
                              <div class="font-mono muted-xs" style="margin-top:0.2rem;">${item.readingMetrics?.wpm ?? 0} WPM · ${item.readingMetrics?.longPauses ?? 0} pauses</div>
                            </td>
                            <td class="font-mono" style="font-weight:700;">${item.totalScore}/100</td>
                            <td><span class="badge badge-pill ${badgeClass(item.riskLevel)}">${escapeHtml(item.riskLevel)}</span></td>
                            <td style="text-align:right;">
                              <div style="display:inline-flex;gap:0.35rem;">
                                <button type="button" class="btn btn-outline btn-sm" data-view-id="${escapeHtml(item.id)}">${iconSvg('eye')} <span>Report</span></button>
                                <button type="button" class="btn btn-outline btn-sm" data-pdf-id="${escapeHtml(item.id)}" title="Download PDF">${iconSvg('download')}</button>
                                <button type="button" class="btn btn-outline btn-sm" data-del-id="${escapeHtml(item.id)}" title="Delete">${iconSvg('trash')}</button>
                              </div>
                            </td>
                          </tr>
                        `
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>

          <div class="dash-mobile-list">
            ${
              filtered.length === 0
                ? `<div style="text-align:center;padding:2rem 1rem;color:var(--ink-500);font-size:0.875rem;">No screening records match the current filters.</div>`
                : filtered
                    .map(
                      (item) => `
                      <article class="dash-mobile-item">
                        <div class="dash-mobile-top">
                          <div>
                            <div style="font-weight:700;font-size:0.95rem;">${escapeHtml(item.childName)}</div>
                            <div class="font-mono muted-xs">${escapeHtml(item.studentCode)} · Age ${item.ageYears} · ${escapeHtml(item.grade)} (${escapeHtml(item.classSection)})</div>
                          </div>
                          <span class="badge badge-pill ${badgeClass(item.riskLevel)}">${escapeHtml(item.riskLevel)}</span>
                        </div>
                        <div class="dash-mobile-metrics">
                          <span class="badge badge-teal">HW: ${item.handwritingFlagCount}/3</span>
                          <span class="badge badge-sky">Voice: ${item.audioFlagCount}/3</span>
                          <span class="font-mono" style="font-size:0.78rem;font-weight:700;">${item.totalScore}/100</span>
                          <span class="font-mono muted-xs">${item.readingMetrics?.wpm ?? 0} WPM · ${item.readingMetrics?.longPauses ?? 0}p</span>
                        </div>
                        <div class="dash-mobile-actions">
                          <button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-view-id="${escapeHtml(item.id)}">${iconSvg('eye')} <span>View Report</span></button>
                          <button type="button" class="btn btn-outline btn-sm" data-pdf-id="${escapeHtml(item.id)}" aria-label="Download PDF" title="Download PDF">${iconSvg('download')}</button>
                          <button type="button" class="btn btn-outline btn-sm" data-del-id="${escapeHtml(item.id)}" aria-label="Delete" title="Delete">${iconSvg('trash')}</button>
                        </div>
                      </article>
                    `
                    )
                    .join('')
            }
          </div>
        </div>
      </div>
    `;

    container.querySelector('#dash-new-screen').addEventListener('click', onStartNew);
    // Export filtered student scores as CSV download (safe against formula injection)
    const csvCell = (val) => {
      const str = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    container.querySelector('#dash-export-csv').addEventListener('click', () => {
      const headers = ['StudentCode', 'Name', 'Age', 'Grade', 'ClassSection', 'Language', 'RiskIndicator', 'CompositeScore', 'FlaggedSignals', 'ReadingWPM', 'ScreenedAt'];
      const rows = filtered.map((s) => [
        csvCell(s.studentCode),
        csvCell(s.childName),
        s.ageYears,
        csvCell(s.grade),
        csvCell(s.classSection),
        csvCell(s.language),
        csvCell(s.riskLevel),
        s.totalScore,
        s.flaggedSignalCount,
        s.readingMetrics?.wpm ?? 0,
        csvCell(s.createdAt),
      ]);
      const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'lexiscreen_class_summary.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    container.querySelectorAll('[data-risk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        riskFilter = btn.getAttribute('data-risk');
        render(container, screenings);
      });
    });

    container.querySelector('#dash-class-filter').addEventListener('change', (e) => {
      classFilter = e.target.value;
      render(container, screenings);
    });

    const searchInput = container.querySelector('#dash-search');
    searchInput.addEventListener('input', (e) => {
      const pos = e.target.selectionStart ?? e.target.value.length;
      searchQuery = e.target.value;
      render(container, screenings);
      const nextInput = container.querySelector('#dash-search');
      if (nextInput) {
        nextInput.focus();
        try {
          nextInput.setSelectionRange(pos, pos);
        } catch {
          // type="search" may not support selection range on all mobile browsers
        }
      }
    });

    container.querySelectorAll('[data-view-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rep = screenings.find((s) => s.id === btn.getAttribute('data-view-id'));
        if (rep) onViewReport(rep);
      });
    });

    container.querySelectorAll('[data-pdf-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rep = screenings.find((s) => s.id === btn.getAttribute('data-pdf-id'));
        if (rep) downloadScreeningPdf(rep);
      });
    });

    container.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.addEventListener('click', () => onDeleteReport(btn.getAttribute('data-del-id')));
    });
  }

  return { render };
}
