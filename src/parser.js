(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./grading.js'));
  } else {
    root.FlexParser = factory(root.FlexGrading);
  }
})(typeof self !== 'undefined' ? self : this, function (Grading) {
  'use strict';

  function parseNumericText(el) {
    if (!el) return NaN;
    const raw = (el.textContent || '').replace(/,/g, '').trim();
    if (raw === '' || raw === '-' || raw === '—' || raw.toUpperCase() === 'N/A') {
      return NaN;
    }
    const num = parseFloat(raw);
    return Number.isFinite(num) ? num : NaN;
  }

  function parseSemester(rootDoc) {
    const doc = rootDoc || document;
    const select = doc.querySelector('select#SemId[name="SemId"], select#SemId');
    if (select && select.options && select.selectedIndex >= 0) {
      const opt = select.options[select.selectedIndex];
      return {
        id: (opt.value || 'default').trim(),
        name: (opt.textContent || opt.value || 'Current Semester').trim(),
      };
    }
    return { id: 'default', name: 'Current Semester' };
  }

  function parseCourseTitle(rawTitle, fallbackCode) {
    const cleaned = String(rawTitle || '').replace(/\s+/g, ' ').trim();
    const fallback = String(fallbackCode || '').trim();

    if (!cleaned) {
      return { code: fallback, name: fallback, section: '', rawTitle: fallback };
    }

    let section = '';
    let withoutSection = cleaned;
    const secMatch = cleaned.match(/\(([^()]+)\)\s*$/);
    if (secMatch) {
      section = secMatch[1].trim();
      withoutSection = cleaned.slice(0, secMatch.index).trim();
    }

    let code = fallback;
    let name = withoutSection;
    const dashIdx = withoutSection.indexOf('-');
    if (dashIdx > 0) {
      const prefix = withoutSection.slice(0, dashIdx).trim();
      const rest = withoutSection.slice(dashIdx + 1).trim();
      if (/^[A-Z0-9]{4,10}$/i.test(prefix)) {
        code = prefix;
        name = rest || prefix;
      }
    }

    return { code, name, section, rawTitle: cleaned };
  }

  function isGrandTotalCard(card) {
    const btn = card.querySelector('.card-header button, .card-header a');
    if (!btn) return false;
    const target = btn.getAttribute('data-target') || btn.getAttribute('href') || '';
    const text = (btn.textContent || '').replace(/\s+/g, ' ').trim();
    return /Grand_Total_Marks/i.test(target) || /Grand\s+Total\s+Marks/i.test(text);
  }

  function parseCategoryCard(card, index) {
    const btn = card.querySelector('.card-header button, .card-header a');
    const name = btn ? (btn.textContent || '').replace(/\s+/g, ' ').trim() : `Category ${index + 1}`;
    const table = card.querySelector('table.sum_table, table');

    if (!table) {
      return {
        index,
        name,
        cardEl: card,
        tableEl: null,
        totalRowEl: null,
        rows: [],
        footerWeightage: NaN,
        footerObtained: NaN,
        stats: Grading.calculateCategoryStats([], NaN, NaN),
      };
    }

    const rows = [];
    table.querySelectorAll('tr.calculationrow').forEach((tr) => {
      rows.push({
        weightage: parseNumericText(tr.querySelector('.weightage')),
        obtained: parseNumericText(tr.querySelector('.ObtMarks')),
        total: parseNumericText(tr.querySelector('.GrandTotal')),
        average: parseNumericText(tr.querySelector('.AverageMarks')),
        stdDev: parseNumericText(tr.querySelector('.StdDev')),
        min: parseNumericText(tr.querySelector('.MinMarks')),
        max: parseNumericText(tr.querySelector('.MaxMarks')),
      });
    });

    // Flex puts totalColumn_<id> in <tfoot> for some tables and inside <tbody> for others
    const totalRowEl = table.querySelector('tr[class*="totalColumn_"]');
    const footerWeightage = totalRowEl ? parseNumericText(totalRowEl.querySelector('.totalColweightage')) : NaN;
    const footerObtained = totalRowEl ? parseNumericText(totalRowEl.querySelector('.totalColObtMarks')) : NaN;

    const stats = Grading.calculateCategoryStats(rows, footerWeightage, footerObtained);

    return {
      index,
      name,
      cardEl: card,
      tableEl: table,
      totalRowEl,
      rows,
      footerWeightage,
      footerObtained,
      stats,
    };
  }

  function parseAllCourses(rootDoc) {
    const doc = rootDoc || document;
    const panes = Array.from(doc.querySelectorAll('div.tab-content > div.tab-pane[id]'));
    const courses = [];

    for (const paneEl of panes) {
      const paneId = paneEl.id.trim();
      if (!paneId) continue;

      // Always scope to paneEl because Flex duplicates id="accordion" in every tab-pane
      const accordionEl = paneEl.querySelector('#accordion, [id="accordion"]') || paneEl;
      const titleEl = accordionEl.querySelector('h5') || paneEl.querySelector('h5');
      const titleInfo = parseCourseTitle(titleEl ? titleEl.textContent : '', paneId);

      const cards = Array.from(paneEl.querySelectorAll('.card'));
      let grandTotalCardEl = null;
      let grandTotalBtnEl = null;
      let grandTotalTableEl = null;
      const categories = [];

      for (const card of cards) {
        if (isGrandTotalCard(card)) {
          grandTotalCardEl = card;
          grandTotalBtnEl = card.querySelector('.card-header button, .card-header a');
          grandTotalTableEl = card.querySelector('table.sum_table, table');
          continue;
        }
        categories.push(parseCategoryCard(card, categories.length));
      }

      const totals = Grading.calculateCourseTotals(categories);
      const defaultCredits = Grading.guessDefaultCreditHours(titleInfo.code, titleInfo.name);

      courses.push({
        paneId,
        code: titleInfo.code,
        name: titleInfo.name,
        section: titleInfo.section,
        rawTitle: titleInfo.rawTitle,
        defaultCredits,
        paneEl,
        accordionEl,
        grandTotalCardEl,
        grandTotalBtnEl,
        grandTotalTableEl,
        categories,
        totals,
      });
    }

    return courses;
  }

  return {
    parseNumericText,
    parseSemester,
    parseCourseTitle,
    parseAllCourses,
  };
});
