'use strict';

const assert = require('assert');
const G = require('../src/grading.js');
const P = require('../src/parser.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err.message}`);
    process.exitCode = 1;
  }
}

function approx(actual, expected, eps = 1e-4, msg = '') {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${msg} Expected ${expected} ± ${eps}, got ${actual}`
  );
}

console.log('Running olirmflexfast unit tests...\n');

// 1. Grading scale & FAST nearest-integer rounding
test('marksToGrade rounding boundaries', () => {
  assert.strictEqual(G.marksToGrade(95).letter, 'A+');
  assert.strictEqual(G.marksToGrade(95).points, 4.0);
  assert.strictEqual(G.marksToGrade(89.5).letter, 'A+');
  assert.strictEqual(G.marksToGrade(89.49).letter, 'A');
  assert.strictEqual(G.marksToGrade(86).letter, 'A');
  assert.strictEqual(G.marksToGrade(85.5).letter, 'A');
  assert.strictEqual(G.marksToGrade(85.49).letter, 'A-');
  assert.strictEqual(G.marksToGrade(81.5).letter, 'A-');
  assert.strictEqual(G.marksToGrade(81.49).letter, 'B+');
  assert.strictEqual(G.marksToGrade(78).points, 3.33);
  assert.strictEqual(G.marksToGrade(74).points, 3.0);
  assert.strictEqual(G.marksToGrade(70).points, 2.67);
  assert.strictEqual(G.marksToGrade(66).points, 2.33);
  assert.strictEqual(G.marksToGrade(62).points, 2.0);
  assert.strictEqual(G.marksToGrade(58).points, 1.67);
  assert.strictEqual(G.marksToGrade(54).points, 1.33);
  assert.strictEqual(G.marksToGrade(49.5).letter, 'D');
  assert.strictEqual(G.marksToGrade(49.5).points, 1.0);
  assert.strictEqual(G.marksToGrade(49.49).letter, 'F');
  assert.strictEqual(G.marksToGrade(49.49).points, 0.0);
  assert.strictEqual(G.marksToGrade(-10).letter, 'F');
  assert.strictEqual(G.marksToGrade(120).letter, 'A+');
});

test('gradeToPoints handles letter and extra grades', () => {
  assert.strictEqual(G.gradeToPoints('A+'), 4.0);
  assert.strictEqual(G.gradeToPoints('a-'), 3.67);
  assert.strictEqual(G.gradeToPoints('W'), null);
  assert.strictEqual(G.gradeToPoints('NC'), null);
  assert.strictEqual(G.gradeToPoints('UNKNOWN'), null);
});

// 2. Credit hour heuristics across all 9 observed Fall 2026 courses
test('guessDefaultCreditHours on all observed Flex courses', () => {
  assert.strictEqual(G.guessDefaultCreditHours('CL1000', 'Introduction to Information and Communication Technology'), 1);
  assert.strictEqual(G.guessDefaultCreditHours('CL1002', 'Programming Fundamentals - Lab'), 1);
  assert.strictEqual(G.guessDefaultCreditHours('CS1002', 'Programming Fundamentals'), 3);
  assert.strictEqual(G.guessDefaultCreditHours('MT1003', 'Calculus and Analytical Geometry'), 3);
  assert.strictEqual(G.guessDefaultCreditHours('SL1012', 'Functional English - Lab'), 1);
  assert.strictEqual(G.guessDefaultCreditHours('SS1007', 'Islamic Studies/Ethics'), 2);
  assert.strictEqual(G.guessDefaultCreditHours('SS1012', 'Functional English'), 2);
  assert.strictEqual(G.guessDefaultCreditHours('SS1013', 'Ideology and Constitution of Pakistan'), 2);
  assert.strictEqual(G.guessDefaultCreditHours('SS1019', 'Understanding Sirat-Un-Nabi (PBUH)'), 1);
});

// 3. Exact live Flex MT1003 Assignment calculation
test('calculateCategoryStats matches live MT1003 Assignment', () => {
  const rows = [
    { weightage: 2, obtained: 114, total: 120, average: 109.76, min: 91, max: 120 },
    { weightage: 1, obtained: 53, total: 55, average: 52.68, min: 49, max: 54 },
    { weightage: 2, obtained: 124, total: 130, average: 120.82, min: 100, max: 128 },
  ];
  const stats = G.calculateCategoryStats(rows, 5, 4.77133);
  approx(stats.weightage, 5, 1e-6, 'weightage');
  approx(stats.obtainedAbs, 4.77133, 1e-5, 'obtainedAbs');
  approx(stats.averageAbs, 4.64592, 1e-5, 'averageAbs');
  approx(stats.avgWeightage, 5, 1e-6, 'avgWeightage');
  assert.strictEqual(stats.hasData, true);
  assert.strictEqual(stats.isBestOfN, false);
});

// 4. CS1002 integer truncation bug (3.33 + 3.33 + 3.33 = 9.99, Flex footer shows 9)
test('calculateCategoryStats reconciles CS1002 3.33*3 footer truncation bug', () => {
  const rows = [
    { weightage: 3.33, obtained: 85, total: 100, average: 75, min: 50, max: 98 },
    { weightage: 3.33, obtained: 88, total: 100, average: 78, min: 55, max: 99 },
    { weightage: 3.33, obtained: 82.785, total: 100, average: 72, min: 45, max: 95 },
  ];
  const exactObt = (85 + 88 + 82.785) / 100 * 3.33; // ~8.51964
  const stats = G.calculateCategoryStats(rows, 9, exactObt);
  approx(stats.weightage, 9.99, 1e-4, 'should keep true sum 9.99, not truncated 9');
  approx(stats.obtainedAbs, exactObt, 1e-4, 'obtainedAbs');
  assert.strictEqual(stats.isBestOfN, false);
});

// 5. Best-of-N drop policy detection
test('calculateCategoryStats detects Best-of-N drop policy', () => {
  const rows = [
    { weightage: 2.5, obtained: 10, total: 10, average: 8, min: 4, max: 10 },
    { weightage: 2.5, obtained: 10, total: 10, average: 7, min: 3, max: 10 },
    { weightage: 2.5, obtained: 10, total: 10, average: 8, min: 5, max: 10 },
    { weightage: 2.5, obtained: 0, total: 10, average: 7, min: 0, max: 10 },
  ];
  // Best 3 of 4 kept: footer wt=7.5, obt=7.5 (raw sum is wt=10, obt=7.5 -> wait diff is 0! test realistic drop)
  const rowsRealistic = [
    { weightage: 2.5, obtained: 9, total: 10, average: 7, min: 3, max: 10 },
    { weightage: 2.5, obtained: 9, total: 10, average: 7, min: 3, max: 10 },
    { weightage: 2.5, obtained: 9, total: 10, average: 7, min: 3, max: 10 },
    { weightage: 2.5, obtained: 4, total: 10, average: 7, min: 3, max: 10 },
  ];
  // Raw sum wt=10, obt=7.75; Best 3 kept wt=7.5, obt=6.75 (diff 1.0 > 0.15)
  const stats = G.calculateCategoryStats(rowsRealistic, 7.5, 6.75);
  assert.strictEqual(stats.isBestOfN, true);
  approx(stats.weightage, 7.5, 1e-4, 'Best-of-N weightage');
  approx(stats.obtainedAbs, 6.75, 1e-4, 'Best-of-N obtained');
  approx(stats.averageAbs, 5.25, 1e-4, 'Best-of-N scaled class average');
});

// 6. Empty and zero-weightage categories
test('calculateCategoryStats ignores empty & zero-weightage categories', () => {
  const emptyStats = G.calculateCategoryStats([], NaN, NaN);
  assert.strictEqual(emptyStats.hasData, false);
  assert.strictEqual(emptyStats.weightage, 0);

  const zeroWtStats = G.calculateCategoryStats(
    [{ weightage: 0, obtained: 10, total: 10, average: 8, min: 5, max: 10 }],
    0,
    0
  );
  assert.strictEqual(zeroWtStats.hasData, false);
  assert.strictEqual(zeroWtStats.weightage, 0);
});

// 7. Course totals aggregation
test('calculateCourseTotals aggregates multiple categories accurately', () => {
  const totals = G.calculateCourseTotals([
    { stats: { hasData: true, weightage: 10, obtainedAbs: 8.5, averageAbs: 7.5, avgWeightage: 10, hasMin: true, minAbs: 5, hasMax: true, maxAbs: 9.8 } },
    { stats: { hasData: true, weightage: 30, obtainedAbs: 24.0, averageAbs: 21.0, avgWeightage: 30, hasMin: true, minAbs: 10, hasMax: true, maxAbs: 29.0 } },
    { stats: { hasData: false, weightage: 0, obtainedAbs: 0, averageAbs: 0, avgWeightage: 0, hasMin: false, hasMax: false } },
  ]);
  approx(totals.totalWeightage, 40, 1e-6);
  approx(totals.totalObtainedAbs, 32.5, 1e-6);
  approx(totals.totalAverageAbs, 28.5, 1e-6);
  approx(totals.remainingWeightage, 60, 1e-6);
  approx(totals.obtainedPct, 81.25, 1e-4);
  approx(totals.averagePct, 71.25, 1e-4);
  approx(totals.paceProjectedMarks, 81.25, 1e-4);
});

// 8. SGPA & CGPA calculations (Semester 1, >1, W/0 CH, repeated course)
test('calculateSGPA excludes W and 0 CH courses', () => {
  const res = G.calculateSGPA([
    { creditHours: 3, points: 4.0 },  // 12
    { creditHours: 3, points: 3.33 }, // 9.99
    { creditHours: 1, points: 3.67 }, // 3.67
    { creditHours: 3, points: null }, // W - excluded
    { creditHours: 0, points: 2.0 },  // 0 CH - excluded
  ]);
  assert.strictEqual(res.creditHours, 7);
  approx(res.sgpa, (12 + 9.99 + 3.67) / 7, 1e-4);
});

test('calculateCGPA Semester 1 equals SGPA', () => {
  const res = G.calculateCGPA(
    [{ creditHours: 3, points: 3.67 }, { creditHours: 1, points: 4.0 }],
    { isSemesterGt1: false, prevCGPA: 2.5, prevCredits: 30 }
  );
  approx(res.cgpa, res.sgpa, 1e-6);
  approx(res.delta, 0, 1e-6);
});

test('calculateCGPA Semester > 1 with repeated course grade replacement', () => {
  // Previous: 30 CH at 3.00 CGPA = 90 QP
  // Current:
  //   New course: 3 CH, A (4.00) -> +12 QP, +3 CH
  //   Repeat course: 3 CH, prev F (0.00) -> new B+ (3.33) -> +9.99 QP, +0 CH
  // Total: 111.99 QP / 33 CH = 3.393636...
  const res = G.calculateCGPA(
    [
      { creditHours: 3, points: 4.0, repeatPrevGrade: '' },
      { creditHours: 3, points: 3.33, repeatPrevGrade: 'F' },
    ],
    { isSemesterGt1: true, prevCGPA: 3.0, prevCredits: 30 }
  );
  assert.strictEqual(res.totalCredits, 33);
  approx(res.cgpa, (90 + 12 + 9.99) / 33, 1e-4);
  approx(res.delta, res.cgpa - 3.0, 1e-4);
});

// 9. Course title parser
test('parseCourseTitle splits code, name, and section cleanly', () => {
  const t1 = P.parseCourseTitle('MT1003-Calculus and Analytical Geometry (BAI-1A)', 'MT1003');
  assert.strictEqual(t1.code, 'MT1003');
  assert.strictEqual(t1.name, 'Calculus and Analytical Geometry');
  assert.strictEqual(t1.section, 'BAI-1A');

  const t2 = P.parseCourseTitle('CL1002-Programming Fundamentals - Lab (BAI-1A)', 'CL1002');
  assert.strictEqual(t2.code, 'CL1002');
  assert.strictEqual(t2.name, 'Programming Fundamentals - Lab');
  assert.strictEqual(t2.section, 'BAI-1A');
});

// 10. Transcript HTML parser
test('parseTranscriptHtml extracts CGPA, earned CH, and course credit hours', () => {
  const sampleHtml = `
    <html><body>
      <div class="summary">Cr. Earned: 17 | CGPA: 3.42</div>
      <table>
        <tr><td>CS1002</td><td>Programming Fundamentals</td><td>3</td><td>A-</td></tr>
        <tr><td>CL1002</td><td>Programming Fundamentals - Lab</td><td>1</td><td>A</td></tr>
      </table>
      <div class="summary">Cr. Earned: 34 | CGPA: 3.55</div>
    </body></html>
  `;
  const parsed = G.parseTranscriptHtml(sampleHtml);
  approx(parsed.prevCGPA, 3.55, 1e-4);
  approx(parsed.prevCredits, 34, 1e-4);
  assert.strictEqual(parsed.courseCreditsMap.CS1002, 3);
  assert.strictEqual(parsed.courseCreditsMap.CL1002, 1);

  const empty = G.parseTranscriptHtml('');
  assert.strictEqual(empty.prevCGPA, null);
  assert.strictEqual(empty.prevCredits, null);
});

console.log(`\nCompleted: ${passed} test(s) passed.`);
