(function () {
  'use strict';

  const Grading = window.FlexGrading;
  const Parser = window.FlexParser;
  if (!Grading || !Parser) return;

  // Prevent duplicate injection
  if (document.documentElement.dataset.fmgInitialized === '1') return;

  const isMarksPage = /\/Student\/StudentMarks/i.test(window.location.pathname) ||
    document.querySelectorAll('div.tab-content > div.tab-pane[id]').length > 0;

  let sidebarRefs = null;
  let currentView = 'marks'; // 'marks' | 'results'
  let resultsViewRefs = null;

  function injectSidebarItem() {
    if (document.getElementById('fmg-sidebar-item')) return null;
    const marksLink = document.querySelector(
      '#m_ver_menu a.m-menu__link[href*="/Student/StudentMarks"], ' +
      'ul.m-menu__nav a[href*="/Student/StudentMarks"], ' +
      '#m_ver_menu a[href="#marks"]'
    );
    if (!marksLink) return null;

    const marksLi = marksLink.closest('li.m-menu__item') || marksLink.closest('li');
    if (!marksLi || !marksLi.parentNode) return null;

    const activeClass = marksLi.classList.contains('m-menu__item--active')
      ? 'm-menu__item--active'
      : 'active';

    const gpaLi = marksLi.cloneNode(true);
    gpaLi.id = 'fmg-sidebar-item';
    gpaLi.classList.remove(activeClass, 'active', 'm-menu__item--active', 'fmg-nav-active');

    const gpaLink = gpaLi.querySelector('a') || gpaLi;
    gpaLink.setAttribute('href', isMarksPage ? '#fmg-results' : '/Student/StudentMarks#fmg-results');
    gpaLink.removeAttribute('onclick');
    gpaLink.setAttribute('title', 'View all courses results and SGPA/CGPA calculator');

    // Replace icon with a crisp outline SVG matching Flex's sidebar style
    const svgIcon =
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="4" y="2" width="16" height="20" rx="2" ry="2"></rect>' +
      '<line x1="8" y1="6" x2="16" y2="6"></line>' +
      '<line x1="8" y1="11" x2="8.01" y2="11"></line>' +
      '<line x1="12" y1="11" x2="12.01" y2="11"></line>' +
      '<line x1="16" y1="11" x2="16.01" y2="11"></line>' +
      '<line x1="8" y1="15" x2="8.01" y2="15"></line>' +
      '<line x1="12" y1="15" x2="12.01" y2="15"></line>' +
      '<line x1="16" y1="15" x2="16" y2="18"></line>' +
      '<line x1="8" y1="18" x2="12" y2="18"></line>' +
      '</svg>';

    const existingIcon = gpaLink.querySelector('.m-menu__link-icon, i, svg, img');
    if (existingIcon) {
      const iconWrap = document.createElement('span');
      iconWrap.className = 'm-menu__link-icon fmg-nav-icon';
      iconWrap.innerHTML = svgIcon;
      existingIcon.replaceWith(iconWrap);
    } else {
      const iconWrap = document.createElement('span');
      iconWrap.className = 'm-menu__link-icon fmg-nav-icon';
      iconWrap.innerHTML = svgIcon;
      gpaLink.prepend(iconWrap);
    }

    // Set label text
    const textEl = gpaLink.querySelector('.m-menu__link-text');
    if (textEl) {
      textEl.textContent = 'GPA & Results';
    } else {
      const nonIconSpan = Array.from(gpaLink.querySelectorAll('span')).find(
        (s) => !s.classList.contains('fmg-nav-icon') && !s.classList.contains('m-menu__link-icon')
      );
      if (nonIconSpan) {
        nonIconSpan.textContent = 'GPA & Results';
      } else {
        const label = document.createElement('span');
        label.className = 'm-menu__link-text';
        label.textContent = 'GPA & Results';
        gpaLink.appendChild(label);
      }
    }

    marksLi.insertAdjacentElement('afterend', gpaLi);
    return { marksLi, marksLink, gpaLi, gpaLink, activeClass };
  }

  sidebarRefs = injectSidebarItem();

  const semester = Parser.parseSemester(document);
  const courses = isMarksPage ? Parser.parseAllCourses(document) : [];

  if (!courses || courses.length === 0) {
    // Non-marks Flex page: sidebar link is injected and navigates to /Student/StudentMarks#fmg-results
    if (sidebarRefs) {
      document.documentElement.dataset.fmgInitialized = '1';
    }
    return;
  }

  document.documentElement.dataset.fmgInitialized = '1';

  const STORAGE_KEY = `fmg_state_${semester.id}`;

  // Storage wrapper (chrome.storage.local with localStorage fallback for local test harness)
  const Storage = {
    hasChromeStorage: typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local,
    load() {
      return new Promise((resolve) => {
        if (this.hasChromeStorage) {
          try {
            chrome.storage.local.get([STORAGE_KEY], (res) => {
              resolve(res && res[STORAGE_KEY] ? res[STORAGE_KEY] : null);
            });
          } catch (_) {
            resolve(null);
          }
        } else {
          try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            resolve(raw ? JSON.parse(raw) : null);
          } catch (_) {
            resolve(null);
          }
        }
      });
    },
    save(data) {
      if (this.hasChromeStorage) {
        try {
          chrome.storage.local.set({ [STORAGE_KEY]: data });
        } catch (_) {
          // ignore storage errors
        }
      } else {
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        } catch (_) {
          // ignore storage errors
        }
      }
    },
  };

  function fmt(num, decimals) {
    if (!Number.isFinite(num)) return '—';
    const d = decimals === undefined ? 2 : decimals;
    return Number(num).toFixed(d);
  }

  function fmtTrim(num, maxDecimals) {
    if (!Number.isFinite(num)) return '—';
    const d = maxDecimals === undefined ? 2 : maxDecimals;
    return parseFloat(num.toFixed(d)).toString();
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function roundInputVal(num) {
    if (!Number.isFinite(num)) return '';
    return parseFloat(num.toFixed(2)).toString();
  }

  // Runtime state (persisted subset + transient what-if overrides)
  const state = {
    projectionMode: 'pace', // 'pace' | 'raw'
    isSemesterGt1: false,
    prevCGPA: 0,
    prevCredits: 0,
    courses: {},
  };

  function getOrCreateCourseState(course) {
    if (!state.courses[course.code]) {
      state.courses[course.code] = {
        creditHours: course.defaultCredits,
        categoryOverrides: {}, // { [catIndex]: number | null }
        remainingObtained: null, // number | null
        directProjectedMarks: null, // number | null (set from GPA table marks input)
        gradeOverride: null, // string | null (set from Grade dropdown)
        repeatPrevGrade: '', // '' | 'F' | 'D' | ...
      };
    }
    return state.courses[course.code];
  }

  courses.forEach((c) => getOrCreateCourseState(c));

  let saveTimer = null;
  function persistState() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const coursePersist = {};
      for (const course of courses) {
        const cs = getOrCreateCourseState(course);
        coursePersist[course.code] = {
          creditHours: cs.creditHours,
          repeatPrevGrade: cs.repeatPrevGrade,
        };
      }
      Storage.save({
        projectionMode: state.projectionMode,
        isSemesterGt1: state.isSemesterGt1,
        prevCGPA: state.prevCGPA,
        prevCredits: state.prevCredits,
        courses: coursePersist,
      });
    }, 180);
  }

  function loadPersistedState(saved) {
    if (!saved || typeof saved !== 'object') return;
    if (saved.projectionMode === 'pace' || saved.projectionMode === 'raw') {
      state.projectionMode = saved.projectionMode;
    }
    if (typeof saved.isSemesterGt1 === 'boolean') {
      state.isSemesterGt1 = saved.isSemesterGt1;
    }
    if (Number.isFinite(Number(saved.prevCGPA))) {
      state.prevCGPA = Grading.clamp(Number(saved.prevCGPA), 0, 4.0);
    }
    if (Number.isFinite(Number(saved.prevCredits))) {
      state.prevCredits = Grading.clamp(Number(saved.prevCredits), 0, 300);
    }
    if (saved.courses && typeof saved.courses === 'object') {
      for (const course of courses) {
        const savedCourse = saved.courses[course.code];
        if (!savedCourse) continue;
        const cs = getOrCreateCourseState(course);
        if (Number.isFinite(Number(savedCourse.creditHours))) {
          cs.creditHours = Grading.clamp(Number(savedCourse.creditHours), 0, 4);
        }
        if (typeof savedCourse.repeatPrevGrade === 'string') {
          cs.repeatPrevGrade = savedCourse.repeatPrevGrade;
        }
      }
    }
  }

  function hasCategoryOverrides(cs) {
    if (cs.remainingObtained !== null) return true;
    return Object.values(cs.categoryOverrides).some((v) => v !== null && Number.isFinite(v));
  }

  function getEffectiveCourseMetrics(course) {
    const cs = getOrCreateCourseState(course);
    const t = course.totals;

    let simWeight = 0;
    let simObtAbs = 0;

    for (const cat of course.categories) {
      const ov = cs.categoryOverrides[cat.index];
      const hasOv = ov !== null && ov !== undefined && Number.isFinite(ov);
      if (hasOv) {
        const wt = cat.stats.hasData && cat.stats.weightage > 0 ? cat.stats.weightage : 0;
        simWeight += wt;
        simObtAbs += ov;
      } else if (cat.stats.hasData && cat.stats.weightage > 0) {
        simWeight += cat.stats.weightage;
        simObtAbs += cat.stats.obtainedAbs;
      }
    }

    const remWeight = Math.max(0, 100 - t.totalWeightage);
    if (cs.remainingObtained !== null && Number.isFinite(cs.remainingObtained) && remWeight > 0) {
      simWeight += remWeight;
      simObtAbs += Grading.clamp(cs.remainingObtained, 0, remWeight);
    }

    let projectedMarks;
    const catMod = hasCategoryOverrides(cs);
    const isUngradedDefault = t.totalWeightage <= 0 && !catMod && cs.directProjectedMarks === null;

    if (cs.directProjectedMarks !== null && Number.isFinite(cs.directProjectedMarks)) {
      projectedMarks = Grading.clamp(cs.directProjectedMarks, 0, 100);
    } else if (catMod) {
      if (cs.remainingObtained !== null || state.projectionMode === 'raw') {
        projectedMarks = Grading.clamp(simObtAbs, 0, 100);
      } else {
        projectedMarks = simWeight > 0 ? Grading.clamp((simObtAbs / simWeight) * 100, 0, 100) : 0;
      }
    } else if (isUngradedDefault) {
      projectedMarks = null;
    } else {
      projectedMarks = state.projectionMode === 'pace'
        ? t.paceProjectedMarks
        : Grading.clamp(t.totalObtainedAbs, 0, 100);
    }

    const hasGradeOverride = Boolean(cs.gradeOverride);
    let gradeLetter;
    let gradePoints;
    let gradeTier;

    if (hasGradeOverride) {
      gradeLetter = cs.gradeOverride;
      gradePoints = Grading.gradeToPoints(cs.gradeOverride);
      gradeTier = Grading.gradeToTier(gradeLetter);
    } else if (projectedMarks === null) {
      gradeLetter = 'NC';
      gradePoints = null;
      gradeTier = 'muted';
    } else {
      const autoGrade = Grading.marksToGrade(projectedMarks);
      gradeLetter = autoGrade.letter;
      gradePoints = autoGrade.points;
      gradeTier = autoGrade.tier;
    }

    const isModified = catMod || cs.directProjectedMarks !== null || hasGradeOverride;

    return {
      actualWeight: t.totalWeightage,
      actualObtAbs: t.totalObtainedAbs,
      actualPct: t.obtainedPct,
      avgWeight: t.totalAverageWeightage,
      avgAbs: t.totalAverageAbs,
      avgPct: t.averagePct,
      diffAbs: t.totalAverageWeightage > 0 ? t.totalObtainedAbs - t.totalAverageAbs : null,
      diffPct: t.totalAverageWeightage > 0 ? t.obtainedPct - t.averagePct : null,
      remainingWeight: remWeight,
      simWeight,
      simObtAbs,
      projectedMarks,
      gradeLetter,
      gradePoints,
      gradeTier,
      hasGradeOverride,
      hasCatOverrides: catMod,
      isModified,
    };
  }

  function buildGradeOptionsHtml(selectedLetter) {
    let html = '';
    for (const g of Grading.FAST_GRADE_SCALE) {
      const sel = selectedLetter === g.letter ? ' selected' : '';
      html += `<option value="${g.letter}"${sel}>${g.letter} (${g.points.toFixed(2)})</option>`;
    }
    for (const g of Grading.EXTRA_GRADES) {
      const sel = selectedLetter === g.letter ? ' selected' : '';
      html += `<option value="${g.letter}"${sel}>${g.label}</option>`;
    }
    return html;
  }

  function buildRepeatOptionsHtml(selectedLetter) {
    let html = `<option value=""${selectedLetter === '' ? ' selected' : ''}>New</option>`;
    for (const g of Grading.FAST_GRADE_SCALE) {
      const sel = selectedLetter === g.letter ? ' selected' : '';
      html += `<option value="${g.letter}"${sel}>${g.letter}</option>`;
    }
    return html;
  }

  function fillFlexCategoryAverages(course) {
    for (const cat of course.categories) {
      const row = cat.totalRowEl;
      if (!row || !cat.stats.hasData) continue;

      const avgCell = row.querySelector('.totalColAverageMarks');
      if (avgCell && avgCell.textContent.trim() === '' && cat.stats.avgWeightage > 0) {
        const span = document.createElement('span');
        span.className = 'fmg-inline-avg';
        span.title = 'Calculated class average absolutes by olirmflexfast';
        span.textContent = fmt(cat.stats.averageAbs, 2);
        avgCell.appendChild(span);
      }

      const minCell = row.querySelector('.totalColMinMarks');
      if (minCell && minCell.textContent.trim() === '' && cat.stats.hasMin) {
        const span = document.createElement('span');
        span.className = 'fmg-inline-avg-muted';
        span.title = 'Calculated minimum absolutes';
        span.textContent = fmt(cat.stats.minAbs, 2);
        minCell.appendChild(span);
      }

      const maxCell = row.querySelector('.totalColMaxMarks');
      if (maxCell && maxCell.textContent.trim() === '' && cat.stats.hasMax) {
        const span = document.createElement('span');
        span.className = 'fmg-inline-avg-muted';
        span.title = 'Calculated maximum absolutes';
        span.textContent = fmt(cat.stats.maxAbs, 2);
        maxCell.appendChild(span);
      }
    }
  }

  function applyGrandTotalRow(course) {
    const table = course.grandTotalTableEl;
    if (!table) return;
    let tbody = table.querySelector('tbody');
    if (!tbody) {
      tbody = document.createElement('tbody');
      table.appendChild(tbody);
    }

    const t = course.totals;
    const hasExistingData = tbody.querySelectorAll('tr:not(.fmg-grand-row)').length > 0;
    if (hasExistingData) return;

    let row = tbody.querySelector('tr.fmg-grand-row');
    if (!row) {
      row = document.createElement('tr');
      row.className = 'fmg-grand-row';
      tbody.appendChild(row);
    }

    row.innerHTML = `
      <td class="text-center">${t.totalWeightage > 0 ? fmtTrim(t.totalWeightage, 2) : '0'}</td>
      <td class="text-center">${t.totalWeightage > 0 ? fmt(t.totalObtainedAbs, 2) : '—'}</td>
      <td class="text-center">${t.totalAverageWeightage > 0 ? fmt(t.totalAverageAbs, 2) : '—'}</td>
      <td class="text-center">${t.hasMin ? fmt(t.totalMinAbs, 2) : '—'}</td>
      <td class="text-center">${t.hasMax ? fmt(t.totalMaxAbs, 2) : '—'}</td>
      <td class="text-center">—</td>
    `;
  }

  function hookGrandTotalButton(course) {
    if (!course.grandTotalBtnEl) return;
    course.grandTotalBtnEl.addEventListener('click', () => {
      setTimeout(() => applyGrandTotalRow(course), 60);
      setTimeout(() => applyGrandTotalRow(course), 250);
    });
  }

  // DOM references map for targeted, focus-preserving updates
  const courseDomRefs = new Map();
  let gpaRefs = null;

  function renderCourseCard(course) {
    const card = document.createElement('div');
    card.className = 'fmg-course-card';
    card.dataset.courseCode = course.code;

    const hasCategories = course.categories.length > 0;
    const remWeight = course.totals.remainingWeightage;

    let simRowsHtml = '';
    for (const cat of course.categories) {
      const s = cat.stats;
      if (s.hasData && s.weightage > 0) {
        simRowsHtml += `
          <tr data-cat-index="${cat.index}">
            <td class="fmg-col-left">
              <strong>${escapeHtml(cat.name)}</strong>
              ${s.isBestOfN ? '<span class="fmg-note-tag">Best-of-N</span>' : ''}
            </td>
            <td>${fmtTrim(s.weightage, 2)}</td>
            <td>${fmt(s.obtainedAbs, 2)}</td>
            <td>${s.avgWeightage > 0 ? fmt(s.averageAbs, 2) : '—'}</td>
            <td>
              <input type="number" step="0.01" min="0" max="${fmtTrim(s.weightage, 2)}"
                class="fmg-input fmg-input--num fmg-cat-input"
                data-course="${escapeHtml(course.code)}"
                data-cat-index="${cat.index}"
                value="${roundInputVal(s.obtainedAbs)}"
                aria-label="Simulated marks for ${escapeHtml(cat.name)}">
            </td>
            <td>
              <span class="fmg-cat-pct">${fmt((s.obtainedAbs / s.weightage) * 100, 1)}%</span>
            </td>
          </tr>
        `;
      } else {
        simRowsHtml += `
          <tr class="fmg-row-empty" data-cat-index="${cat.index}">
            <td class="fmg-col-left">${escapeHtml(cat.name)} <span class="fmg-note-muted">(unentered / 0 wt)</span></td>
            <td>0</td>
            <td>—</td>
            <td>—</td>
            <td><span class="fmg-note-muted">Use Remaining</span></td>
            <td>—</td>
          </tr>
        `;
      }
    }

    if (remWeight > 0.01) {
      simRowsHtml += `
        <tr class="fmg-row-remaining">
          <td class="fmg-col-left">
            <strong>Remaining Weightage</strong>
            <div class="fmg-note-muted">Unentered quizzes, finals, labs, etc.</div>
          </td>
          <td>${fmtTrim(remWeight, 2)}</td>
          <td>—</td>
          <td>—</td>
          <td>
            <div class="fmg-range-cell">
              <input type="range" step="0.5" min="0" max="${fmtTrim(remWeight, 2)}"
                class="fmg-range fmg-rem-range"
                data-course="${escapeHtml(course.code)}"
                aria-label="Simulate remaining weightage slider">
              <input type="number" step="0.1" min="0" max="${fmtTrim(remWeight, 2)}"
                class="fmg-input fmg-input--num fmg-rem-input"
                data-course="${escapeHtml(course.code)}"
                placeholder="auto"
                aria-label="Simulate remaining weightage marks">
            </div>
          </td>
          <td><span class="fmg-rem-pct">—</span></td>
        </tr>
      `;
    }

    card.innerHTML = `
      <div class="fmg-course-card-header">
        <h6 class="fmg-course-card-title">
          <span>Marks Summary &amp; What-If Simulator</span>
          <span class="fmg-chip-modified" data-role="mod-chip" hidden>Simulated</span>
        </h6>
        <div class="fmg-course-card-actions">
          <button type="button" class="fmg-btn fmg-btn-header fmg-course-reset" data-course="${escapeHtml(course.code)}">Reset</button>
          <button type="button" class="fmg-btn fmg-btn-header fmg-jump-gpa">GPA Calculator ↓</button>
        </div>
      </div>
      <div class="fmg-course-card-body">
        <div class="fmg-kpi-grid">
          <div class="fmg-kpi-box fmg-kpi-box--brand">
            <span class="fmg-kpi-label">Total Absolutes</span>
            <div class="fmg-kpi-value-row">
              <span class="fmg-kpi-value" data-role="total-abs">0.00</span>
              <span class="fmg-kpi-denom" data-role="total-wt">/ 0</span>
            </div>
            <div class="fmg-kpi-sub">
              <span data-role="total-pct">0.0%</span>
              <span class="fmg-note-muted" data-role="sim-total-note" hidden></span>
            </div>
          </div>

          <div class="fmg-kpi-box fmg-kpi-box--avg">
            <span class="fmg-kpi-label">Class Average Absolutes</span>
            <div class="fmg-kpi-value-row">
              <span class="fmg-kpi-value" data-role="avg-abs">—</span>
              <span class="fmg-kpi-denom" data-role="avg-wt"></span>
            </div>
            <div class="fmg-kpi-sub">
              <span data-role="avg-pct"></span>
              <span class="fmg-diff fmg-diff--neutral" data-role="avg-diff" hidden></span>
            </div>
          </div>

          <div class="fmg-kpi-box fmg-kpi-box--grade">
            <span class="fmg-kpi-label">Projected Grade &amp; Impact</span>
            <div class="fmg-kpi-value-row">
              <span class="fmg-grade-badge fmg-grade--muted" data-role="grade-badge">—</span>
              <span class="fmg-kpi-value" data-role="grade-pts" style="font-size:17px;">—</span>
            </div>
            <div class="fmg-kpi-sub">
              <span data-role="projected-marks-text">Projected: 0.0 / 100</span>
              <span class="fmg-note-tag" data-role="custom-grade-tag" hidden>Custom Grade</span>
            </div>
          </div>
        </div>

        <div class="fmg-progress-wrap">
          <div class="fmg-progress-legend">
            <span data-role="progress-you">Your pace: 0%</span>
            <span data-role="progress-avg">Class avg: —</span>
          </div>
          <div class="fmg-progress-track">
            <div class="fmg-progress-fill" data-role="progress-fill" style="width: 0%;"></div>
            <div class="fmg-progress-marker" data-role="progress-marker" style="left: 0%;" hidden title="Class Average"></div>
          </div>
        </div>

        ${hasCategories ? `
          <div class="fmg-sim-toggle-bar" role="button" tabindex="0" aria-expanded="true" data-role="sim-toggle">
            <span>Interactive What-If Marks &amp; Remaining Weightage Simulator</span>
            <span data-role="sim-chevron">▾ Hide</span>
          </div>
          <div class="fmg-sim-panel" data-role="sim-panel">
            <div class="fmg-table-wrap">
              <table class="fmg-table">
                <thead>
                  <tr>
                    <th class="fmg-col-left">Assessment Category</th>
                    <th>Weightage</th>
                    <th>Your Abs</th>
                    <th>Class Avg</th>
                    <th>What-If Abs</th>
                    <th>Category %</th>
                  </tr>
                </thead>
                <tbody>${simRowsHtml}</tbody>
              </table>
            </div>
            <div class="fmg-sim-footer">
              <span data-role="sim-summary-text">Edit any category or remaining weightage to preview your grade and GPA.</span>
              <span class="fmg-grade-pick-inline">
                <label>Simulate Grade:</label>
                <select class="fmg-select fmg-course-grade-select" data-course="${escapeHtml(course.code)}" aria-label="Simulate grade for ${escapeHtml(course.code)}">
                  ${buildGradeOptionsHtml('F')}
                </select>
              </span>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    // Insert right below #accordion inside this course's tab-pane
    if (course.accordionEl && course.accordionEl !== course.paneEl && course.accordionEl.parentNode === course.paneEl) {
      course.accordionEl.insertAdjacentElement('afterend', card);
    } else {
      course.paneEl.appendChild(card);
    }

    // Wire collapsible toggle
    const toggleBar = card.querySelector('[data-role="sim-toggle"]');
    const simPanel = card.querySelector('[data-role="sim-panel"]');
    const chevron = card.querySelector('[data-role="sim-chevron"]');
    if (toggleBar && simPanel) {
      const toggleFn = () => {
        const isHidden = simPanel.hasAttribute('hidden');
        if (isHidden) {
          simPanel.removeAttribute('hidden');
          toggleBar.setAttribute('aria-expanded', 'true');
          if (chevron) chevron.textContent = '▾ Hide';
        } else {
          simPanel.setAttribute('hidden', '');
          toggleBar.setAttribute('aria-expanded', 'false');
          if (chevron) chevron.textContent = '▸ Show';
        }
      };
      toggleBar.addEventListener('click', toggleFn);
      toggleBar.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleFn();
        }
      });
    }

    // Jump to GPA calculator button
    const jumpBtn = card.querySelector('.fmg-jump-gpa');
    if (jumpBtn) {
      jumpBtn.addEventListener('click', () => {
        const portlet = document.querySelector('.fmg-gpa-portlet');
        if (portlet) {
          portlet.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    }

    // Reset course button
    const resetBtn = card.querySelector('.fmg-course-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        resetCourseSimulation(course.code);
      });
    }

    // Category What-If inputs
    card.querySelectorAll('.fmg-cat-input').forEach((input) => {
      input.addEventListener('input', () => {
        const idx = parseInt(input.dataset.catIndex, 10);
        const cs = getOrCreateCourseState(course);
        const cat = course.categories.find((c) => c.index === idx);
        const maxWt = cat ? cat.stats.weightage : 100;
        const val = parseFloat(input.value);
        if (Number.isFinite(val)) {
          cs.categoryOverrides[idx] = Grading.clamp(val, 0, maxWt);
        } else {
          delete cs.categoryOverrides[idx];
        }
        cs.directProjectedMarks = null;
        cs.gradeOverride = null;
        refreshAllUI(input);
      });
    });

    // Remaining weightage slider & numeric input
    const remRange = card.querySelector('.fmg-rem-range');
    const remInput = card.querySelector('.fmg-rem-input');
    const onRemainingChange = (rawVal, sourceEl) => {
      const cs = getOrCreateCourseState(course);
      if (rawVal === '' || !Number.isFinite(parseFloat(rawVal))) {
        cs.remainingObtained = null;
      } else {
        cs.remainingObtained = Grading.clamp(parseFloat(rawVal), 0, remWeight);
      }
      cs.directProjectedMarks = null;
      cs.gradeOverride = null;
      refreshAllUI(sourceEl);
    };
    if (remRange) {
      remRange.addEventListener('input', () => onRemainingChange(remRange.value, remRange));
    }
    if (remInput) {
      remInput.addEventListener('input', () => onRemainingChange(remInput.value, remInput));
    }

    // Course card inline grade dropdown
    const gradeSelect = card.querySelector('.fmg-course-grade-select');
    if (gradeSelect) {
      gradeSelect.addEventListener('change', () => {
        const cs = getOrCreateCourseState(course);
        cs.gradeOverride = gradeSelect.value;
        refreshAllUI(gradeSelect);
      });
    }

    courseDomRefs.set(course.code, {
      card,
      modChip: card.querySelector('[data-role="mod-chip"]'),
      totalAbs: card.querySelector('[data-role="total-abs"]'),
      totalWt: card.querySelector('[data-role="total-wt"]'),
      totalPct: card.querySelector('[data-role="total-pct"]'),
      simTotalNote: card.querySelector('[data-role="sim-total-note"]'),
      avgAbs: card.querySelector('[data-role="avg-abs"]'),
      avgWt: card.querySelector('[data-role="avg-wt"]'),
      avgPct: card.querySelector('[data-role="avg-pct"]'),
      avgDiff: card.querySelector('[data-role="avg-diff"]'),
      gradeBadge: card.querySelector('[data-role="grade-badge"]'),
      gradePts: card.querySelector('[data-role="grade-pts"]'),
      projectedMarksText: card.querySelector('[data-role="projected-marks-text"]'),
      customGradeTag: card.querySelector('[data-role="custom-grade-tag"]'),
      progressYou: card.querySelector('[data-role="progress-you"]'),
      progressAvg: card.querySelector('[data-role="progress-avg"]'),
      progressFill: card.querySelector('[data-role="progress-fill"]'),
      progressMarker: card.querySelector('[data-role="progress-marker"]'),
      simSummaryText: card.querySelector('[data-role="sim-summary-text"]'),
      remRange,
      remInput,
      remPct: card.querySelector('.fmg-rem-pct'),
      gradeSelect,
      catInputs: Array.from(card.querySelectorAll('.fmg-cat-input')),
    });
  }

  function setActiveView(mode, opts) {
    const options = opts || {};
    const mainPortlet = document.querySelector('.m-content .m-portlet') || document.querySelector('.m-portlet');
    const resultsView = resultsViewRefs ? resultsViewRefs.container : null;
    currentView = mode === 'results' ? 'results' : 'marks';

    if (currentView === 'results') {
      if (mainPortlet) mainPortlet.setAttribute('hidden', '');
      if (resultsView) resultsView.removeAttribute('hidden');
      if (sidebarRefs) {
        sidebarRefs.marksLi.classList.remove(sidebarRefs.activeClass, 'active', 'm-menu__item--active', 'fmg-nav-active');
        sidebarRefs.gpaLi.classList.add(sidebarRefs.activeClass, 'fmg-nav-active');
      }
      try { window.sessionStorage.setItem('fmg_view', 'results'); } catch (_) {}
      try {
        if (window.location.hash !== '#fmg-results') {
          window.history.replaceState(null, '', window.location.pathname + window.location.search + '#fmg-results');
        }
      } catch (_) {}
      if (!options.skipScroll) {
        const contentTop = document.querySelector('.m-content');
        if (contentTop) contentTop.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else {
      if (mainPortlet) mainPortlet.removeAttribute('hidden');
      if (resultsView) resultsView.setAttribute('hidden', '');
      if (sidebarRefs) {
        sidebarRefs.gpaLi.classList.remove(sidebarRefs.activeClass, 'active', 'm-menu__item--active', 'fmg-nav-active');
        sidebarRefs.marksLi.classList.add(sidebarRefs.activeClass);
      }
      try { window.sessionStorage.removeItem('fmg_view'); } catch (_) {}
      try {
        if (window.location.hash === '#fmg-results') {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      } catch (_) {}
    }
  }

  function jumpToCourseMarks(code) {
    const course = courses.find((c) => c.code === code);
    if (!course) return;
    if (currentView === 'results') {
      setActiveView('marks', { skipScroll: true });
    }
    const tabLink = document.querySelector(
      `ul.nav-tabs a[href="#${CSS.escape(course.paneId)}"], a[data-toggle="tab"][href="#${CSS.escape(course.paneId)}"]`
    );
    if (tabLink) {
      tabLink.click();
    }
    const ref = courseDomRefs.get(course.code);
    setTimeout(() => {
      if (ref && ref.card) {
        ref.card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        course.paneEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
  }

  function renderResultsOverview() {
    const container = document.createElement('div');
    container.id = 'fmg-results-view';
    container.className = 'fmg-results-view';
    container.setAttribute('hidden', '');

    let tilesHtml = '';
    for (const course of courses) {
      const catChips = course.categories
        .filter((cat) => cat.stats.hasData && cat.stats.weightage > 0)
        .map((cat) => `<span class="fmg-cat-chip">${escapeHtml(cat.name)}: <strong>${fmt(cat.stats.obtainedAbs, 2)}</strong>/${fmtTrim(cat.stats.weightage, 2)}</span>`)
        .join('');
      const remChip = course.totals.remainingWeightage > 0.01
        ? `<span class="fmg-cat-chip fmg-cat-chip--rem">Remaining: ${fmtTrim(course.totals.remainingWeightage, 2)}</span>`
        : '';

      tilesHtml += `
        <div class="fmg-result-tile" data-tile-course="${escapeHtml(course.code)}">
          <div class="fmg-tile-top">
            <div class="fmg-tile-title-wrap">
              <div class="fmg-tile-code">${escapeHtml(course.code)}${course.section ? ` <span class="fmg-tile-section">(${escapeHtml(course.section)})</span>` : ''}</div>
              <div class="fmg-tile-name">${escapeHtml(course.name)}</div>
            </div>
            <div class="fmg-tile-grade-wrap">
              <span class="fmg-grade-badge fmg-grade--muted" data-role="tile-grade">NC</span>
              <span class="fmg-tile-pts" data-role="tile-pts">Excluded</span>
            </div>
          </div>

          <div class="fmg-tile-metrics">
            <div class="fmg-tile-metric">
              <span class="fmg-kpi-label">Total Absolutes</span>
              <div>
                <span class="fmg-tile-num" data-role="tile-abs">—</span>
                <span class="fmg-kpi-denom" data-role="tile-wt">/ 0</span>
              </div>
              <span class="fmg-note-muted" data-role="tile-pct">No graded items yet</span>
            </div>
            <div class="fmg-tile-metric">
              <span class="fmg-kpi-label">Class Average</span>
              <div>
                <span class="fmg-tile-num" data-role="tile-avg">—</span>
                <span class="fmg-kpi-denom" data-role="tile-avg-wt"></span>
              </div>
              <span class="fmg-diff fmg-diff--neutral" data-role="tile-diff" hidden></span>
            </div>
          </div>

          <div class="fmg-progress-wrap" style="margin-bottom:10px;">
            <div class="fmg-progress-legend">
              <span data-role="tile-prog-you">Your pace: —</span>
              <span data-role="tile-prog-avg">Class avg: —</span>
            </div>
            <div class="fmg-progress-track">
              <div class="fmg-progress-fill" data-role="tile-prog-fill" style="width:0%;"></div>
              <div class="fmg-progress-marker" data-role="tile-prog-marker" style="left:0%;" hidden></div>
            </div>
          </div>

          <div class="fmg-cat-chips">
            ${catChips || '<span class="fmg-note-muted">No graded categories entered yet.</span>'}
            ${remChip}
          </div>

          <div class="fmg-tile-footer">
            <span class="fmg-note-muted" data-role="tile-proj">No graded marks yet</span>
            <button type="button" class="fmg-btn fmg-btn-outline fmg-btn-sm" data-open-course="${escapeHtml(course.code)}">Open Course Marks →</button>
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="fmg-results-header">
        <div class="fmg-results-header-left">
          <h4 class="fmg-results-title">All Courses Results &amp; GPA Overview</h4>
          <span class="fmg-gpa-head-sem">${escapeHtml(semester.name)}</span>
        </div>
        <button type="button" class="fmg-btn fmg-btn-header" id="fmg-back-to-marks">← Back to Marks</button>
      </div>
      <div class="fmg-results-body">
        <div class="fmg-results-grid">${tilesHtml}</div>
      </div>
    `;

    const mainPortlet = document.querySelector('.m-content .m-portlet') || document.querySelector('.m-portlet');
    const contentContainer = document.querySelector('.m-content');
    if (mainPortlet && mainPortlet.parentNode) {
      mainPortlet.insertAdjacentElement('afterend', container);
    } else if (contentContainer) {
      contentContainer.appendChild(container);
    } else {
      document.body.appendChild(container);
    }

    container.querySelector('#fmg-back-to-marks').addEventListener('click', () => {
      setActiveView('marks');
    });

    container.querySelectorAll('[data-open-course]').forEach((btn) => {
      btn.addEventListener('click', () => jumpToCourseMarks(btn.dataset.openCourse));
    });

    const tileRefs = new Map();
    for (const course of courses) {
      const tile = container.querySelector(`[data-tile-course="${CSS.escape(course.code)}"]`);
      if (!tile) continue;
      tileRefs.set(course.code, {
        tile,
        gradeBadge: tile.querySelector('[data-role="tile-grade"]'),
        ptsEl: tile.querySelector('[data-role="tile-pts"]'),
        absEl: tile.querySelector('[data-role="tile-abs"]'),
        wtEl: tile.querySelector('[data-role="tile-wt"]'),
        pctEl: tile.querySelector('[data-role="tile-pct"]'),
        avgEl: tile.querySelector('[data-role="tile-avg"]'),
        avgWtEl: tile.querySelector('[data-role="tile-avg-wt"]'),
        diffEl: tile.querySelector('[data-role="tile-diff"]'),
        progYou: tile.querySelector('[data-role="tile-prog-you"]'),
        progAvg: tile.querySelector('[data-role="tile-prog-avg"]'),
        progFill: tile.querySelector('[data-role="tile-prog-fill"]'),
        progMarker: tile.querySelector('[data-role="tile-prog-marker"]'),
        projEl: tile.querySelector('[data-role="tile-proj"]'),
      });
    }

    resultsViewRefs = { container, tileRefs };
  }

  function renderGpaPortlet() {
    const portlet = document.createElement('div');
    portlet.className = 'fmg-gpa-portlet';

    let rowsHtml = '';
    for (const course of courses) {
      rowsHtml += `
        <tr data-course-row="${escapeHtml(course.code)}">
          <td class="fmg-col-left">
            <button type="button" class="fmg-course-link" data-jump-course="${escapeHtml(course.code)}">
              ${escapeHtml(course.code)}
              <span class="fmg-course-subname">${escapeHtml(course.name)}</span>
            </button>
          </td>
          <td>
            <input type="number" step="1" min="0" max="4"
              class="fmg-input fmg-input--num fmg-ch-input"
              data-course="${escapeHtml(course.code)}"
              aria-label="Credit hours for ${escapeHtml(course.code)}">
          </td>
          <td data-role="row-abs">—</td>
          <td data-role="row-avg">—</td>
          <td>
            <input type="number" step="0.5" min="0" max="100"
              class="fmg-input fmg-input--wide fmg-marks-input"
              data-course="${escapeHtml(course.code)}"
              placeholder="—"
              aria-label="Simulated marks out of 100 for ${escapeHtml(course.code)}">
          </td>
          <td>
            <select class="fmg-select fmg-grade-select" data-course="${escapeHtml(course.code)}" aria-label="Grade for ${escapeHtml(course.code)}">
              ${buildGradeOptionsHtml('F')}
            </select>
          </td>
          <td data-role="row-pts" style="font-weight:600;">—</td>
          <td class="fmg-repeat-col">
            <select class="fmg-select fmg-repeat-select" data-course="${escapeHtml(course.code)}" aria-label="Previous grade for ${escapeHtml(course.code)}">
              ${buildRepeatOptionsHtml('')}
            </select>
          </td>
          <td>
            <button type="button" class="fmg-btn fmg-btn-outline fmg-btn-sm fmg-row-reset" data-course="${escapeHtml(course.code)}" title="Reset simulated values">↺</button>
          </td>
        </tr>
      `;
    }

    const scaleChipsHtml = Grading.FAST_GRADE_SCALE.map((g) => {
      const tierClass = `fmg-grade--${g.tier}`;
      const range = g.letter === 'A+' ? '90–100%' : g.letter === 'F' ? '0–49%' : `${g.min}–${g.min + 3}%`;
      return `<span class="fmg-scale-chip"><span class="fmg-grade-badge ${tierClass}" style="min-width:28px;padding:1px 6px;font-size:10px;">${g.letter}</span> <strong>${g.points.toFixed(2)}</strong> ${range}</span>`;
    }).join('');

    portlet.innerHTML = `
      <div class="fmg-gpa-head">
        <div class="fmg-gpa-head-title">
          <span>SGPA &amp; CGPA Calculator</span>
          <span class="fmg-gpa-head-sem">${escapeHtml(semester.name)}</span>
        </div>
        <div class="fmg-gpa-head-tools">
          <div class="fmg-segmented" role="group" aria-label="Marks projection mode">
            <button type="button" class="fmg-seg-btn" data-mode="pace" title="Projects your current percentage pace to /100">Pace Projection (%)</button>
            <button type="button" class="fmg-seg-btn" data-mode="raw" title="Uses only raw absolutes earned so far out of 100">Earned So Far (Raw)</button>
          </div>
          <button type="button" class="fmg-btn fmg-btn-header" id="fmg-reset-all">Reset All</button>
        </div>
      </div>

      <div class="fmg-gpa-body">
        <div class="fmg-sem-bar">
          <label class="fmg-sem-toggle-label">
            <input type="checkbox" id="fmg-sem-gt1-toggle">
            <span>Semester &gt; 1 (Include Previous CGPA &amp; Completed Credit Hours)</span>
          </label>
          <div class="fmg-sem-fields" id="fmg-sem-fields" hidden>
            <label class="fmg-field-inline">
              Previous CGPA
              <input type="number" step="0.01" min="0" max="4" class="fmg-input fmg-input--wide" id="fmg-prev-cgpa" placeholder="3.20">
            </label>
            <label class="fmg-field-inline">
              Completed CH
              <input type="number" step="1" min="0" max="300" class="fmg-input fmg-input--num" id="fmg-prev-credits" placeholder="18">
            </label>
            <button type="button" class="fmg-btn fmg-btn-brand fmg-btn-sm" id="fmg-autofill-transcript">Auto-fill from Transcript</button>
            <span class="fmg-transcript-status" id="fmg-transcript-status"></span>
          </div>
        </div>

        <div class="fmg-gpa-kpi-grid">
          <div class="fmg-gpa-kpi fmg-gpa-kpi--sgpa">
            <div class="fmg-kpi-label">Projected SGPA</div>
            <div class="fmg-gpa-kpi-num" id="fmg-kpi-sgpa">0.00</div>
            <div class="fmg-gpa-kpi-meta" id="fmg-kpi-sgpa-meta">0 credit hours counted</div>
          </div>

          <div class="fmg-gpa-kpi fmg-gpa-kpi--cgpa">
            <div class="fmg-kpi-label">Projected CGPA</div>
            <div class="fmg-gpa-kpi-num" id="fmg-kpi-cgpa">0.00</div>
            <div class="fmg-gpa-kpi-meta">
              <span id="fmg-kpi-cgpa-meta">Same as SGPA (Semester 1)</span>
              <span class="fmg-diff fmg-diff--neutral" id="fmg-kpi-cgpa-delta" hidden></span>
            </div>
          </div>

          <div class="fmg-gpa-kpi fmg-gpa-kpi--overall">
            <div class="fmg-kpi-label">Overall Absolutes vs Class Avg</div>
            <div class="fmg-gpa-kpi-num" id="fmg-kpi-overall">—</div>
            <div class="fmg-gpa-kpi-meta">
              <span id="fmg-kpi-overall-avg">Class avg: —</span>
              <span class="fmg-diff fmg-diff--neutral" id="fmg-kpi-overall-diff" hidden></span>
            </div>
          </div>
        </div>

        <div class="fmg-table-wrap">
          <table class="fmg-table">
            <thead class="fmg-gpa-table-thead">
              <tr>
                <th class="fmg-col-left">Course</th>
                <th>CH</th>
                <th>Actual Abs</th>
                <th>Class Avg</th>
                <th>Simulated / 100</th>
                <th>Grade</th>
                <th>Grade Pts</th>
                <th class="fmg-repeat-col">Prev Grade</th>
                <th>Reset</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>

        <details class="fmg-scale-details">
          <summary>FAST-NUCES 4.00 Absolute Grading Scale (Standard Rounding: 81.5% → 82% A-)</summary>
          <div class="fmg-scale-grid">${scaleChipsHtml}</div>
        </details>

        <div class="fmg-gpa-footnote">
          <span>Tip: Credit hours are auto-estimated from course codes (Labs = 1, Humanities = 2, Sirat/Quran = 1, Core = 3) — edit any CH cell to save automatically.</span>
          <span>Click any course code to jump to its marks tab.</span>
        </div>
      </div>
    `;

    // Inject right below #fmg-results-view (or the main Student Marks portlet) inside .m-content
    const contentContainer = document.querySelector('.m-content');
    const resultsAnchor = resultsViewRefs ? resultsViewRefs.container : null;
    const mainPortlet = document.querySelector('.m-content .m-portlet') || document.querySelector('.m-portlet');
    if (resultsAnchor && resultsAnchor.parentNode) {
      resultsAnchor.insertAdjacentElement('afterend', portlet);
    } else if (mainPortlet && mainPortlet.parentNode) {
      mainPortlet.insertAdjacentElement('afterend', portlet);
    } else if (contentContainer) {
      contentContainer.appendChild(portlet);
    } else {
      document.body.appendChild(portlet);
    }

    // Wire mode toggle buttons
    portlet.querySelectorAll('.fmg-seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.projectionMode = btn.dataset.mode;
        // Clear direct marks overrides only if switching modes? Keep explicit user overrides intact.
        persistState();
        refreshAllUI(null);
      });
    });

    // Wire Reset All
    portlet.querySelector('#fmg-reset-all').addEventListener('click', () => {
      for (const course of courses) {
        const cs = getOrCreateCourseState(course);
        cs.categoryOverrides = {};
        cs.remainingObtained = null;
        cs.directProjectedMarks = null;
        cs.gradeOverride = null;
      }
      refreshAllUI(null);
    });

    // Wire Semester > 1 toggle and inputs
    const semToggle = portlet.querySelector('#fmg-sem-gt1-toggle');
    const prevCgpaInput = portlet.querySelector('#fmg-prev-cgpa');
    const prevCreditsInput = portlet.querySelector('#fmg-prev-credits');
    const autofillBtn = portlet.querySelector('#fmg-autofill-transcript');
    const transcriptStatus = portlet.querySelector('#fmg-transcript-status');

    semToggle.addEventListener('change', () => {
      state.isSemesterGt1 = semToggle.checked;
      persistState();
      refreshAllUI(semToggle);
    });

    prevCgpaInput.addEventListener('input', () => {
      const val = parseFloat(prevCgpaInput.value);
      state.prevCGPA = Number.isFinite(val) ? Grading.clamp(val, 0, 4.0) : 0;
      persistState();
      refreshAllUI(prevCgpaInput);
    });

    prevCreditsInput.addEventListener('input', () => {
      const val = parseFloat(prevCreditsInput.value);
      state.prevCredits = Number.isFinite(val) ? Grading.clamp(val, 0, 300) : 0;
      persistState();
      refreshAllUI(prevCreditsInput);
    });

    autofillBtn.addEventListener('click', async () => {
      const link = document.querySelector('a.m-menu__link[href*="/Student/Transcript"], a[href*="/Student/Transcript"]');
      if (!link || !link.href) {
        transcriptStatus.textContent = 'Transcript link not found on this page.';
        transcriptStatus.className = 'fmg-transcript-status is-err';
        return;
      }

      autofillBtn.disabled = true;
      transcriptStatus.textContent = 'Reading transcript…';
      transcriptStatus.className = 'fmg-transcript-status';

      try {
        const res = await fetch(link.href, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const html = await res.text();
        const parsed = Grading.parseTranscriptHtml(html);

        let filledCount = 0;
        if (parsed.prevCGPA !== null) {
          state.prevCGPA = parsed.prevCGPA;
          prevCgpaInput.value = parsed.prevCGPA.toFixed(2);
          filledCount += 1;
        }
        if (parsed.prevCredits !== null) {
          state.prevCredits = parsed.prevCredits;
          prevCreditsInput.value = fmtTrim(parsed.prevCredits, 1);
          filledCount += 1;
        }
        let chUpdated = 0;
        for (const course of courses) {
          const norm = course.code.replace(/\s|-/g, '').toUpperCase();
          if (Object.prototype.hasOwnProperty.call(parsed.courseCreditsMap, norm)) {
            getOrCreateCourseState(course).creditHours = parsed.courseCreditsMap[norm];
            chUpdated += 1;
          }
        }

        if (filledCount > 0 || chUpdated > 0) {
          const parts = [];
          if (parsed.prevCGPA !== null) parts.push(`CGPA ${parsed.prevCGPA.toFixed(2)}`);
          if (parsed.prevCredits !== null) parts.push(`${fmtTrim(parsed.prevCredits, 1)} CH`);
          if (chUpdated > 0) parts.push(`${chUpdated} course CH`);
          transcriptStatus.textContent = `Loaded: ${parts.join(', ')}`;
          transcriptStatus.className = 'fmg-transcript-status is-ok';
          persistState();
          refreshAllUI(null);
        } else {
          transcriptStatus.textContent = 'No prior CGPA/CH found (enter manually).';
          transcriptStatus.className = 'fmg-transcript-status is-err';
        }
      } catch (err) {
        transcriptStatus.textContent = 'Could not load transcript (enter manually).';
        transcriptStatus.className = 'fmg-transcript-status is-err';
      } finally {
        autofillBtn.disabled = false;
      }
    });

    // Wire course row links, inputs, selects, and reset buttons
    portlet.querySelectorAll('[data-jump-course]').forEach((btn) => {
      btn.addEventListener('click', () => {
        jumpToCourseMarks(btn.dataset.jumpCourse);
      });
    });

    portlet.querySelectorAll('.fmg-ch-input').forEach((input) => {
      input.addEventListener('input', () => {
        const cs = getOrCreateCourseState(courses.find((c) => c.code === input.dataset.course));
        const val = parseFloat(input.value);
        cs.creditHours = Number.isFinite(val) ? Grading.clamp(val, 0, 4) : 0;
        persistState();
        refreshAllUI(input);
      });
    });

    portlet.querySelectorAll('.fmg-marks-input').forEach((input) => {
      input.addEventListener('input', () => {
        const cs = getOrCreateCourseState(courses.find((c) => c.code === input.dataset.course));
        if (input.value === '' || !Number.isFinite(parseFloat(input.value))) {
          cs.directProjectedMarks = null;
        } else {
          cs.directProjectedMarks = Grading.clamp(parseFloat(input.value), 0, 100);
        }
        cs.gradeOverride = null;
        refreshAllUI(input);
      });
    });

    portlet.querySelectorAll('.fmg-grade-select').forEach((select) => {
      select.addEventListener('change', () => {
        const cs = getOrCreateCourseState(courses.find((c) => c.code === select.dataset.course));
        cs.gradeOverride = select.value;
        refreshAllUI(select);
      });
    });

    portlet.querySelectorAll('.fmg-repeat-select').forEach((select) => {
      select.addEventListener('change', () => {
        const cs = getOrCreateCourseState(courses.find((c) => c.code === select.dataset.course));
        cs.repeatPrevGrade = select.value;
        persistState();
        refreshAllUI(select);
      });
    });

    portlet.querySelectorAll('.fmg-row-reset').forEach((btn) => {
      btn.addEventListener('click', () => {
        resetCourseSimulation(btn.dataset.course);
      });
    });

    const rowRefs = new Map();
    for (const course of courses) {
      const tr = portlet.querySelector(`tr[data-course-row="${CSS.escape(course.code)}"]`);
      if (!tr) continue;
      rowRefs.set(course.code, {
        tr,
        chInput: tr.querySelector('.fmg-ch-input'),
        absCell: tr.querySelector('[data-role="row-abs"]'),
        avgCell: tr.querySelector('[data-role="row-avg"]'),
        marksInput: tr.querySelector('.fmg-marks-input'),
        gradeSelect: tr.querySelector('.fmg-grade-select'),
        ptsCell: tr.querySelector('[data-role="row-pts"]'),
        repeatSelect: tr.querySelector('.fmg-repeat-select'),
      });
    }

    gpaRefs = {
      portlet,
      modeBtns: Array.from(portlet.querySelectorAll('.fmg-seg-btn')),
      semToggle,
      semFields: portlet.querySelector('#fmg-sem-fields'),
      prevCgpaInput,
      prevCreditsInput,
      sgpaEl: portlet.querySelector('#fmg-kpi-sgpa'),
      sgpaMetaEl: portlet.querySelector('#fmg-kpi-sgpa-meta'),
      cgpaEl: portlet.querySelector('#fmg-kpi-cgpa'),
      cgpaMetaEl: portlet.querySelector('#fmg-kpi-cgpa-meta'),
      cgpaDeltaEl: portlet.querySelector('#fmg-kpi-cgpa-delta'),
      overallEl: portlet.querySelector('#fmg-kpi-overall'),
      overallAvgEl: portlet.querySelector('#fmg-kpi-overall-avg'),
      overallDiffEl: portlet.querySelector('#fmg-kpi-overall-diff'),
      rowRefs,
    };
  }

  function resetCourseSimulation(courseCode) {
    const course = courses.find((c) => c.code === courseCode);
    if (!course) return;
    const cs = getOrCreateCourseState(course);
    cs.categoryOverrides = {};
    cs.remainingObtained = null;
    cs.directProjectedMarks = null;
    cs.gradeOverride = null;
    refreshAllUI(null);
  }

  function setDiffBadge(el, diff, suffix) {
    if (!el) return;
    if (diff === null || !Number.isFinite(diff)) {
      el.setAttribute('hidden', '');
      return;
    }
    el.removeAttribute('hidden');
    const sign = diff > 0.005 ? '+' : '';
    const word = diff > 0.005 ? 'above avg' : diff < -0.005 ? 'below avg' : 'at avg';
    el.textContent = `${sign}${fmt(diff, 2)}${suffix || ''} ${word}`;
    el.className = 'fmg-diff ' + (diff > 0.005 ? 'fmg-diff--pos' : diff < -0.005 ? 'fmg-diff--neg' : 'fmg-diff--neutral');
  }

  function refreshAllUI(sourceEl) {
    const activeEntries = [];
    let overallObtSum = 0;
    let overallWtSum = 0;
    let overallAvgSum = 0;
    let overallAvgWtSum = 0;

    for (const course of courses) {
      const cs = getOrCreateCourseState(course);
      const m = getEffectiveCourseMetrics(course);

      overallObtSum += m.actualObtAbs;
      overallWtSum += m.actualWeight;
      if (m.avgWeight > 0) {
        overallAvgSum += m.avgAbs;
        overallAvgWtSum += m.avgWeight;
      }

      activeEntries.push({
        code: course.code,
        creditHours: cs.creditHours,
        points: m.gradePoints,
        repeatPrevGrade: state.isSemesterGt1 ? cs.repeatPrevGrade : '',
      });

      // Update per-course summary card
      const ref = courseDomRefs.get(course.code);
      if (ref) {
        if (m.isModified) {
          ref.modChip.removeAttribute('hidden');
        } else {
          ref.modChip.setAttribute('hidden', '');
        }

        ref.totalAbs.textContent = m.actualWeight > 0 ? fmt(m.actualObtAbs, 2) : '—';
        ref.totalWt.textContent = `/ ${m.actualWeight > 0 ? fmtTrim(m.actualWeight, 2) : '0'}`;
        ref.totalPct.textContent = m.actualWeight > 0 ? `${fmt(m.actualPct, 1)}% earned` : 'No graded items yet';

        if (m.hasCatOverrides) {
          ref.simTotalNote.removeAttribute('hidden');
          ref.simTotalNote.textContent = `• Sim: ${fmt(m.simObtAbs, 2)} / ${fmtTrim(m.simWeight, 2)}`;
        } else {
          ref.simTotalNote.setAttribute('hidden', '');
        }

        if (m.avgWeight > 0) {
          ref.avgAbs.textContent = fmt(m.avgAbs, 2);
          ref.avgWt.textContent = `/ ${fmtTrim(m.avgWeight, 2)}`;
          ref.avgPct.textContent = `${fmt(m.avgPct, 1)}% class avg`;
          setDiffBadge(ref.avgDiff, m.diffAbs, '');
        } else {
          ref.avgAbs.textContent = '—';
          ref.avgWt.textContent = '';
          ref.avgPct.textContent = 'No class average posted';
          ref.avgDiff.setAttribute('hidden', '');
        }

        ref.gradeBadge.textContent = m.gradeLetter;
        ref.gradeBadge.className = `fmg-grade-badge fmg-grade--${m.gradeTier}`;
        ref.gradePts.textContent = m.gradePoints !== null ? `${m.gradePoints.toFixed(2)} pts` : 'Excluded';
        ref.projectedMarksText.textContent = m.projectedMarks !== null
          ? `Projected: ${fmt(m.projectedMarks, 1)} / 100`
          : 'No graded marks yet';

        if (m.hasGradeOverride) {
          ref.customGradeTag.removeAttribute('hidden');
        } else {
          ref.customGradeTag.setAttribute('hidden', '');
        }

        // Progress bar
        const fillPct = Grading.clamp(m.actualWeight > 0 ? m.actualPct : 0, 0, 100);
        ref.progressFill.style.width = `${fillPct}%`;
        ref.progressYou.textContent = `Your pace: ${m.actualWeight > 0 ? fmt(m.actualPct, 1) + '%' : '—'}`;
        if (m.avgWeight > 0) {
          const avgPos = Grading.clamp(m.avgPct, 0, 100);
          ref.progressMarker.style.left = `${avgPos}%`;
          ref.progressMarker.removeAttribute('hidden');
          ref.progressAvg.textContent = `Class avg: ${fmt(m.avgPct, 1)}%`;
        } else {
          ref.progressMarker.setAttribute('hidden', '');
          ref.progressAvg.textContent = 'Class avg: —';
        }

        // Update category What-If inputs without clobbering focused input
        for (const catInput of ref.catInputs) {
          const idx = parseInt(catInput.dataset.catIndex, 10);
          const cat = course.categories.find((c) => c.index === idx);
          if (!cat || !cat.stats.hasData) continue;
          const ov = cs.categoryOverrides[idx];
          const isOv = ov !== null && ov !== undefined && Number.isFinite(ov);
          const effAbs = isOv ? ov : cat.stats.obtainedAbs;

          if (catInput !== sourceEl) {
            catInput.value = roundInputVal(effAbs);
          }
          catInput.classList.toggle('fmg-input--modified', isOv);

          const tr = catInput.closest('tr');
          if (tr) {
            tr.classList.toggle('fmg-row-modified', isOv);
            const pctEl = tr.querySelector('.fmg-cat-pct');
            if (pctEl && cat.stats.weightage > 0) {
              pctEl.textContent = `${fmt((effAbs / cat.stats.weightage) * 100, 1)}%`;
            }
          }
        }

        // Update remaining weightage controls
        const remWt = m.remainingWeight;
        if (remWt > 0.01) {
          const hasRemOv = cs.remainingObtained !== null && Number.isFinite(cs.remainingObtained);
          const defaultRemAbs = m.actualWeight > 0 ? (m.actualObtAbs / m.actualWeight) * remWt : 0;
          const displayRem = hasRemOv ? cs.remainingObtained : defaultRemAbs;

          if (ref.remRange && ref.remRange !== sourceEl) {
            ref.remRange.value = roundInputVal(displayRem);
          }
          if (ref.remInput && ref.remInput !== sourceEl) {
            ref.remInput.value = hasRemOv ? roundInputVal(cs.remainingObtained) : '';
          }
          if (ref.remInput) {
            ref.remInput.classList.toggle('fmg-input--modified', hasRemOv);
          }
          if (ref.remPct) {
            ref.remPct.textContent = hasRemOv
              ? `${fmt((cs.remainingObtained / remWt) * 100, 1)}%`
              : `${fmt((defaultRemAbs / remWt) * 100, 1)}% pace`;
          }
        }

        if (ref.gradeSelect && ref.gradeSelect !== sourceEl) {
          ref.gradeSelect.value = m.gradeLetter;
          ref.gradeSelect.classList.toggle('fmg-select--modified', m.hasGradeOverride);
        }

        if (ref.simSummaryText) {
          if (m.hasGradeOverride) {
            ref.simSummaryText.textContent = `Custom grade ${m.gradeLetter} selected (overrides marks projection).`;
          } else if (m.hasCatOverrides || cs.directProjectedMarks !== null) {
            const ptsText = m.gradePoints !== null ? `${m.gradePoints.toFixed(2)} pts` : 'Excluded';
            const marksText = m.projectedMarks !== null ? `${fmt(m.projectedMarks, 1)} / 100` : '—';
            ref.simSummaryText.textContent = `Simulated total: ${marksText} → ${m.gradeLetter} (${ptsText}).`;
          } else {
            ref.simSummaryText.textContent = 'Edit any category or remaining weightage to preview your grade and GPA.';
          }
        }
      }

      // Update Results Overview tile (sidebar dedicated view)
      if (resultsViewRefs) {
        const tr = resultsViewRefs.tileRefs.get(course.code);
        if (tr) {
          tr.tile.classList.toggle('fmg-tile-modified', m.isModified);
          tr.gradeBadge.textContent = m.gradeLetter;
          tr.gradeBadge.className = `fmg-grade-badge fmg-grade--${m.gradeTier}`;
          tr.ptsEl.textContent = m.gradePoints !== null ? `${m.gradePoints.toFixed(2)} pts` : 'Excluded';

          tr.absEl.textContent = m.actualWeight > 0 ? fmt(m.actualObtAbs, 2) : '—';
          tr.wtEl.textContent = `/ ${m.actualWeight > 0 ? fmtTrim(m.actualWeight, 2) : '0'}`;
          tr.pctEl.textContent = m.actualWeight > 0 ? `${fmt(m.actualPct, 1)}% earned` : 'No graded items yet';

          if (m.avgWeight > 0) {
            tr.avgEl.textContent = fmt(m.avgAbs, 2);
            tr.avgWtEl.textContent = `/ ${fmtTrim(m.avgWeight, 2)}`;
            setDiffBadge(tr.diffEl, m.diffAbs, '');
          } else {
            tr.avgEl.textContent = '—';
            tr.avgWtEl.textContent = '';
            tr.diffEl.setAttribute('hidden', '');
          }

          const fillPct = Grading.clamp(m.actualWeight > 0 ? m.actualPct : 0, 0, 100);
          tr.progFill.style.width = `${fillPct}%`;
          tr.progYou.textContent = `Your pace: ${m.actualWeight > 0 ? fmt(m.actualPct, 1) + '%' : '—'}`;
          if (m.avgWeight > 0) {
            tr.progMarker.style.left = `${Grading.clamp(m.avgPct, 0, 100)}%`;
            tr.progMarker.removeAttribute('hidden');
            tr.progAvg.textContent = `Class avg: ${fmt(m.avgPct, 1)}%`;
          } else {
            tr.progMarker.setAttribute('hidden', '');
            tr.progAvg.textContent = 'Class avg: —';
          }

          tr.projEl.textContent = m.projectedMarks !== null
            ? `${m.isModified ? 'Simulated' : 'Projected'}: ${fmt(m.projectedMarks, 1)} / 100 (${cs.creditHours} CH)`
            : `Not graded yet (${cs.creditHours} CH)`;
        }
      }

      // Update GPA Calculator table row
      if (gpaRefs) {
        const rr = gpaRefs.rowRefs.get(course.code);
        if (rr) {
          rr.tr.classList.toggle('fmg-row-modified', m.isModified);
          if (rr.chInput !== sourceEl) {
            rr.chInput.value = String(cs.creditHours);
          }
          rr.absCell.textContent = m.actualWeight > 0 ? `${fmt(m.actualObtAbs, 2)} / ${fmtTrim(m.actualWeight, 2)}` : '—';
          rr.avgCell.textContent = m.avgWeight > 0 ? `${fmt(m.avgAbs, 2)} / ${fmtTrim(m.avgWeight, 2)}` : '—';

          if (rr.marksInput !== sourceEl) {
            rr.marksInput.value = m.projectedMarks !== null ? roundInputVal(m.projectedMarks) : '';
          }
          rr.marksInput.classList.toggle('fmg-input--modified', cs.directProjectedMarks !== null || m.hasCatOverrides);

          if (rr.gradeSelect !== sourceEl) {
            rr.gradeSelect.value = m.gradeLetter;
          }
          rr.gradeSelect.classList.toggle('fmg-select--modified', m.hasGradeOverride);

          if (rr.repeatSelect && rr.repeatSelect !== sourceEl) {
            rr.repeatSelect.value = cs.repeatPrevGrade;
          }

          rr.ptsCell.textContent = m.gradePoints !== null ? m.gradePoints.toFixed(2) : '—';
        }
      }
    }

    // Update GPA Calculator KPIs & controls
    if (gpaRefs) {
      gpaRefs.modeBtns.forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.mode === state.projectionMode);
      });

      gpaRefs.portlet.classList.toggle('is-sem-gt1', state.isSemesterGt1);
      if (gpaRefs.semToggle !== sourceEl) {
        gpaRefs.semToggle.checked = state.isSemesterGt1;
      }
      if (state.isSemesterGt1) {
        gpaRefs.semFields.removeAttribute('hidden');
      } else {
        gpaRefs.semFields.setAttribute('hidden', '');
      }
      if (gpaRefs.prevCgpaInput !== sourceEl && state.prevCGPA > 0) {
        gpaRefs.prevCgpaInput.value = fmtTrim(state.prevCGPA, 3);
      }
      if (gpaRefs.prevCreditsInput !== sourceEl && state.prevCredits > 0) {
        gpaRefs.prevCreditsInput.value = fmtTrim(state.prevCredits, 1);
      }

      const cgpaRes = Grading.calculateCGPA(activeEntries, {
        isSemesterGt1: state.isSemesterGt1,
        prevCGPA: state.prevCGPA,
        prevCredits: state.prevCredits,
      });

      gpaRefs.sgpaEl.textContent = cgpaRes.sgpa.toFixed(2);
      gpaRefs.sgpaMetaEl.textContent = `${fmtTrim(cgpaRes.semesterCredits, 1)} credit hours counted`;

      gpaRefs.cgpaEl.textContent = cgpaRes.cgpa.toFixed(2);
      if (state.isSemesterGt1 && state.prevCredits > 0) {
        gpaRefs.cgpaMetaEl.textContent = `${fmtTrim(cgpaRes.totalCredits, 1)} total CH (prev ${state.prevCGPA.toFixed(2)})`;
        gpaRefs.cgpaDeltaEl.removeAttribute('hidden');
        const dSign = cgpaRes.delta > 0.0005 ? '+' : '';
        gpaRefs.cgpaDeltaEl.textContent = `${dSign}${cgpaRes.delta.toFixed(2)}`;
        gpaRefs.cgpaDeltaEl.className = 'fmg-diff ' + (cgpaRes.delta > 0.0005 ? 'fmg-diff--pos' : cgpaRes.delta < -0.0005 ? 'fmg-diff--neg' : 'fmg-diff--neutral');
      } else {
        gpaRefs.cgpaMetaEl.textContent = 'Same as SGPA (Semester 1)';
        gpaRefs.cgpaDeltaEl.setAttribute('hidden', '');
      }

      if (overallWtSum > 0) {
        const youPct = (overallObtSum / overallWtSum) * 100;
        gpaRefs.overallEl.textContent = `${fmt(youPct, 1)}%`;
        if (overallAvgWtSum > 0) {
          const avgPct = (overallAvgSum / overallAvgWtSum) * 100;
          gpaRefs.overallAvgEl.textContent = `Class avg: ${fmt(avgPct, 1)}%`;
          setDiffBadge(gpaRefs.overallDiffEl, youPct - avgPct, '%');
        } else {
          gpaRefs.overallAvgEl.textContent = `${fmt(overallObtSum, 2)} / ${fmtTrim(overallWtSum, 2)} total abs`;
          gpaRefs.overallDiffEl.setAttribute('hidden', '');
        }
      } else {
        gpaRefs.overallEl.textContent = '—';
        gpaRefs.overallAvgEl.textContent = 'No graded marks yet';
        gpaRefs.overallDiffEl.setAttribute('hidden', '');
      }
    }
  }

  async function init() {
    const saved = await Storage.load();
    loadPersistedState(saved);

    for (const course of courses) {
      fillFlexCategoryAverages(course);
      applyGrandTotalRow(course);
      hookGrandTotalButton(course);
      renderCourseCard(course);
    }

    renderResultsOverview();
    renderGpaPortlet();

    if (sidebarRefs) {
      sidebarRefs.gpaLink.addEventListener('click', (e) => {
        e.preventDefault();
        setActiveView('results');
      });
      sidebarRefs.marksLink.addEventListener('click', (e) => {
        if (currentView === 'results') {
          e.preventDefault();
          setActiveView('marks');
        }
      });
    }

    refreshAllUI(null);

    let savedView = null;
    try { savedView = window.sessionStorage.getItem('fmg_view'); } catch (_) {}
    if (window.location.hash === '#fmg-results' || savedView === 'results') {
      setActiveView('results', { skipScroll: true });
    }
  }

  init();
})();
