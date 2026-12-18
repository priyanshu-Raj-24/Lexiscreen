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

        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;border-radius:0.75rem;border:1px solid var(--teal-200);background:rgba(240,253,250,0.55);padding:0.65rem 1rem;font-size:0.75rem;color:var(--teal-900);">
          <span style="display:inline-flex;align-items:center;gap:0.45rem;font-weight:600;">${iconSvg('lock')} Scores-only database: zero raw handwriting photos or voice recordings are stored here.</span>
          <span class="font-mono">Raw media stored: 0 bytes</span>
        </div>

        <div class="grid-4">
          <div class="card" style="padding:1rem;">
            <span class="muted-xs" style="font-weight:600;">Total Screened</span>
            <div class="font-mono" style="font-size:1.65rem;font-weight:700;margin-top:0.2rem;">${counts.total}</div>
          </div>
          <div class="card" style="padding:1rem;border-color:var(--rose-200);background:rgba(255,241,242,0.55);">
            <span class="muted-xs" style="font-weight:600;color:var(--rose-800);">Elevated (High)</span>
            <div class="font-mono" style="font-size:1.65rem;font-weight:700;color:var(--rose-900);margin-top:0.2rem;">${counts.high}</div>
          </div>
          <div class="card" style="padding:1rem;border-color:var(--amber-200);background:rgba(255,251,235,0.6);">
            <span class="muted-xs" style="font-weight:600;color:var(--amber-800);">Moderate Indicators</span>
            <div class="font-mono" style="font-size:1.65rem;font-weight:700;color:var(--amber-900);margin-top:0.2rem;">${counts.moderate}</div>
          </div>
          <div class="card" style="padding:1rem;border-color:var(--teal-200);background:rgba(240,253,250,0.6);">
            <span class="muted-xs" style="font-weight:600;color:var(--teal-800);">Low Indicators</span>
            <div class="font-mono" style="font-size:1.65rem;font-weight:700;color:var(--teal-900);margin-top:0.2rem;">${counts.low}</div>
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
          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
            <select id="dash-class-filter" class="select" style="width:auto;padding:0.4rem 0.7rem;font-size:0.75rem;">
              ${classes
                .map(
                  (c) => `<option value="${escapeHtml(c)}" ${c === classFilter ? 'selected' : ''}>${
                    c === 'ALL' ? 'All Classes' : `Class ${escapeHtml(c)}`
                  }</option>`
                )
                .join('')}
            </select>
            <input id="dash-search" type="text" value="${escapeHtml(searchQuery)}" placeholder="Search student or ID..." class="input" style="width:12.5rem;padding:0.4rem 0.75rem;font-size:0.75rem;" />
          </div>
        </div>

        <div class="card" style="padding:0;overflow:hidden;">
          <div class="table-wrap">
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
                              <div class="font-mono muted-xs" style="margin-top:0.2rem;">${item.readingMetrics.wpm} WPM · ${item.readingMetrics.longPauses} pauses</div>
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
        </div>
      </div>
    `;

    container.querySelector('#dash-new-screen').addEventListener('click', onStartNew);
    // Export filtered student scores as CSV download
    container.querySelector('#dash-export-csv').addEventListener('click', () => {
      const headers = ['StudentCode', 'Name', 'Age', 'Grade', 'ClassSection', 'Language', 'RiskIndicator', 'CompositeScore', 'FlaggedSignals', 'ReadingWPM', 'ScreenedAt'];
      const rows = filtered.map((s) => [
        s.studentCode,
        `"${s.childName.replace(/"/g, '""')}"`,
        s.ageYears,
        s.grade,
        s.classSection,
        s.language,
        s.riskLevel,
        s.totalScore,
        s.flaggedSignalCount,
        s.readingMetrics.wpm,
        s.createdAt,
      ]);
      const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'lexiscreen_class_summary.csv';
      a.click();
      URL.revokeObjectURL(url);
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
      searchQuery = e.target.value;
      render(container, screenings);
      const nextInput = container.querySelector('#dash-search');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(searchQuery.length, searchQuery.length);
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
