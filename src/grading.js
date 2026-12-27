(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FlexGrading = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FAST_GRADE_SCALE = [
    { letter: 'A+', min: 90, points: 4.00, tier: 'a' },
    { letter: 'A',  min: 86, points: 4.00, tier: 'a' },
    { letter: 'A-', min: 82, points: 3.67, tier: 'a' },
    { letter: 'B+', min: 78, points: 3.33, tier: 'b' },
    { letter: 'B',  min: 74, points: 3.00, tier: 'b' },
    { letter: 'B-', min: 70, points: 2.67, tier: 'b' },
    { letter: 'C+', min: 66, points: 2.33, tier: 'c' },
    { letter: 'C',  min: 62, points: 2.00, tier: 'c' },
    { letter: 'C-', min: 58, points: 1.67, tier: 'c' },
    { letter: 'D+', min: 54, points: 1.33, tier: 'd' },
    { letter: 'D',  min: 50, points: 1.00, tier: 'd' },
    { letter: 'F',  min: 0,  points: 0.00, tier: 'f' },
  ];

  const EXTRA_GRADES = [
    { letter: 'W',  points: null, label: 'W (Withdrawn)', tier: 'muted' },
    { letter: 'NC', points: null, label: 'NC (Exclude)',  tier: 'muted' },
  ];

  const GRADE_MAP = new Map();
  FAST_GRADE_SCALE.forEach((g) => GRADE_MAP.set(g.letter, g));
  EXTRA_GRADES.forEach((g) => GRADE_MAP.set(g.letter, g));

  function clamp(value, min, max) {
    if (!Number.isFinite(value)) return min;
    return Math.max(min, Math.min(max, value));
  }

  function marksToGrade(marks) {
    if (!Number.isFinite(marks)) {
      return { letter: 'F', points: 0.00, tier: 'f', rounded: 0 };
    }
    const clamped = clamp(marks, 0, 100);
    const rounded = Math.round(clamped);
    for (const entry of FAST_GRADE_SCALE) {
      if (rounded >= entry.min) {
        return { letter: entry.letter, points: entry.points, tier: entry.tier, rounded };
      }
    }
    return { letter: 'F', points: 0.00, tier: 'f', rounded };
  }

  function gradeToPoints(letter) {
    if (!letter || typeof letter !== 'string') return null;
    const entry = GRADE_MAP.get(letter.trim().toUpperCase());
    return entry ? entry.points : null;
  }

  function gradeToTier(letter) {
    if (!letter || typeof letter !== 'string') return 'muted';
    const entry = GRADE_MAP.get(letter.trim().toUpperCase());
    return entry ? entry.tier : 'muted';
  }

  function guessDefaultCreditHours(courseCode, courseTitle) {
    const code = String(courseCode || '').trim();
    const title = String(courseTitle || '').trim();

    if (/^[A-Z]L\d/i.test(code) || /\bLab\b/i.test(title)) {
      return 1;
    }
    if (/Sirat|Quran/i.test(title)) {
      return 1;
    }
    if (/Islamic Studies|Ideology and Constitution|Pakistan Studies|Functional English|Expository Writing|Communication and Presentation|Technical and Business Writing/i.test(title)) {
      return 2;
    }
    return 3;
  }

  function calculateCategoryStats(rows, footerWeightage, footerObtained) {
    let rowWeightSum = 0;
    let rowObtAbs = 0;
    let rowAvgWeightSum = 0;
    let rowAvgAbs = 0;
    let rowMinAbs = 0;
    let rowMaxAbs = 0;
    let hasMin = false;
    let hasMax = false;
    let validRows = 0;

    const list = Array.isArray(rows) ? rows : [];
    for (const row of list) {
      const weightage = row.weightage;
      const obtained = row.obtained;
      const total = row.total;
      const average = row.average;
      const min = row.min;
      const max = row.max;

      if (!Number.isFinite(weightage) || weightage <= 0 || !Number.isFinite(total) || total <= 0) {
        continue;
      }

      const hasObt = Number.isFinite(obtained);
      const hasAvg = Number.isFinite(average);
      if (!hasObt && !hasAvg) {
        continue;
      }

      validRows += 1;
      if (hasObt) {
        rowWeightSum += weightage;
        rowObtAbs += (obtained / total) * weightage;
      }
      if (hasAvg) {
        rowAvgWeightSum += weightage;
        rowAvgAbs += (average / total) * weightage;
      }
      if (Number.isFinite(min)) {
        rowMinAbs += (min / total) * weightage;
        hasMin = true;
      }
      if (Number.isFinite(max)) {
        rowMaxAbs += (max / total) * weightage;
        hasMax = true;
      }
    }

    const hasFooterWt = Number.isFinite(footerWeightage) && footerWeightage > 0;
    const hasFooterObt = Number.isFinite(footerObtained);

    let weightage = rowWeightSum;
    let obtainedAbs = rowObtAbs;
    let averageAbs = rowAvgAbs;
    let avgWeightage = rowAvgWeightSum;
    let minAbs = hasMin ? rowMinAbs : null;
    let maxAbs = hasMax ? rowMaxAbs : null;
    let isBestOfN = false;

    if (rowWeightSum === 0 && hasFooterWt && hasFooterObt) {
      weightage = footerWeightage;
      obtainedAbs = footerObtained;
      averageAbs = 0;
      avgWeightage = 0;
    } else if (
      hasFooterObt &&
      hasFooterWt &&
      rowWeightSum > footerWeightage + 0.5 &&
      Math.abs(rowObtAbs - footerObtained) > 0.15
    ) {
      // Best-of-N drop detected (e.g., 4 quizzes summing to 10 wt but best 3 kept for 7.5 wt)
      isBestOfN = true;
      weightage = footerWeightage;
      obtainedAbs = footerObtained;
      const scaleFactor = rowAvgWeightSum > 0 ? footerWeightage / rowAvgWeightSum : 0;
      averageAbs = rowAvgWeightSum > 0 ? rowAvgAbs * scaleFactor : 0;
      avgWeightage = rowAvgWeightSum > 0 ? footerWeightage : 0;
      if (hasMin && rowWeightSum > 0) minAbs = rowMinAbs * (footerWeightage / rowWeightSum);
      if (hasMax && rowWeightSum > 0) maxAbs = rowMaxAbs * (footerWeightage / rowWeightSum);
    }

    const hasData = validRows > 0 || (hasFooterWt && hasFooterObt);
    return {
      weightage,
      obtainedAbs,
      averageAbs,
      avgWeightage,
      minAbs,
      maxAbs,
      hasMin: minAbs !== null,
      hasMax: maxAbs !== null,
      hasData,
      isBestOfN,
    };
  }

  function calculateCourseTotals(categories) {
    let totalWeightage = 0;
    let totalObtainedAbs = 0;
    let totalAverageAbs = 0;
    let totalAverageWeightage = 0;
    let totalMinAbs = 0;
    let totalMaxAbs = 0;
    let hasMin = false;
    let hasMax = false;

    const list = Array.isArray(categories) ? categories : [];
    for (const cat of list) {
      const stats = cat.stats || cat;
      if (!stats || !stats.hasData) continue;

      if (Number.isFinite(stats.weightage) && stats.weightage > 0) {
        totalWeightage += stats.weightage;
        totalObtainedAbs += Number.isFinite(stats.obtainedAbs) ? stats.obtainedAbs : 0;
      }
      if (Number.isFinite(stats.avgWeightage) && stats.avgWeightage > 0) {
        totalAverageWeightage += stats.avgWeightage;
        totalAverageAbs += Number.isFinite(stats.averageAbs) ? stats.averageAbs : 0;
      }
      if (stats.hasMin && Number.isFinite(stats.minAbs)) {
        totalMinAbs += stats.minAbs;
        hasMin = true;
      }
      if (stats.hasMax && Number.isFinite(stats.maxAbs)) {
        totalMaxAbs += stats.maxAbs;
        hasMax = true;
      }
    }

    const remainingWeightage = Math.max(0, 100 - totalWeightage);
    const obtainedPct = totalWeightage > 0 ? (totalObtainedAbs / totalWeightage) * 100 : 0;
    const averagePct = totalAverageWeightage > 0 ? (totalAverageAbs / totalAverageWeightage) * 100 : 0;
    const paceProjectedMarks = totalWeightage > 0 ? clamp(obtainedPct, 0, 100) : 0;

    return {
      totalWeightage,
      totalObtainedAbs,
      totalAverageAbs,
      totalAverageWeightage,
      totalMinAbs: hasMin ? totalMinAbs : null,
      totalMaxAbs: hasMax ? totalMaxAbs : null,
      hasMin,
      hasMax,
      remainingWeightage,
      obtainedPct,
      averagePct,
      paceProjectedMarks,
    };
  }

  function calculateSGPA(courseEntries) {
    let totalQP = 0;
    let totalCH = 0;
    const list = Array.isArray(courseEntries) ? courseEntries : [];

    for (const entry of list) {
      const ch = Number(entry.creditHours);
      const pts = entry.points;
      if (!Number.isFinite(ch) || ch <= 0 || pts === null || !Number.isFinite(pts)) {
        continue;
      }
      totalQP += ch * pts;
      totalCH += ch;
    }

    return {
      sgpa: totalCH > 0 ? clamp(totalQP / totalCH, 0, 4.00) : 0,
      qualityPoints: totalQP,
      creditHours: totalCH,
    };
  }

  function calculateCGPA(courseEntries, options) {
    const opts = options || {};
    const sgpaResult = calculateSGPA(courseEntries);
    const isSemesterGt1 = Boolean(opts.isSemesterGt1);
    const prevCGPA = Number(opts.prevCGPA);
    const prevCredits = Number(opts.prevCredits);

    if (!isSemesterGt1 || !Number.isFinite(prevCredits) || prevCredits <= 0) {
      return {
        cgpa: sgpaResult.sgpa,
        sgpa: sgpaResult.sgpa,
        totalCredits: sgpaResult.creditHours,
        totalQualityPoints: sgpaResult.qualityPoints,
        semesterCredits: sgpaResult.creditHours,
        delta: 0,
      };
    }

    const safePrevCGPA = clamp(Number.isFinite(prevCGPA) ? prevCGPA : 0, 0, 4.00);
    let cumQP = safePrevCGPA * prevCredits;
    let cumCH = prevCredits;

    const list = Array.isArray(courseEntries) ? courseEntries : [];
    for (const entry of list) {
      const ch = Number(entry.creditHours);
      const pts = entry.points;
      if (!Number.isFinite(ch) || ch <= 0 || pts === null || !Number.isFinite(pts)) {
        continue;
      }

      const prevPts = entry.repeatPrevGrade ? gradeToPoints(entry.repeatPrevGrade) : null;
      if (prevPts !== null && Number.isFinite(prevPts)) {
        // Repeated/improved course replaces prior grade without adding credit hours again
        cumQP += (pts - prevPts) * ch;
      } else {
        cumQP += pts * ch;
        cumCH += ch;
      }
    }

    const cgpa = cumCH > 0 ? clamp(cumQP / cumCH, 0, 4.00) : 0;
    return {
      cgpa,
      sgpa: sgpaResult.sgpa,
      totalCredits: cumCH,
      totalQualityPoints: cumQP,
      semesterCredits: sgpaResult.creditHours,
      delta: cgpa - safePrevCGPA,
    };
  }

  function parseTranscriptHtml(htmlString) {
    const result = {
      prevCGPA: null,
      prevCredits: null,
      courseCreditsMap: {},
    };
    if (!htmlString || typeof htmlString !== 'string') {
      return result;
    }

    const extractFromText = (text) => {
      const clean = text.replace(/\s+/g, ' ');
      const cgpaMatches = [...clean.matchAll(/CGPA\s*[:=]?\s*(\d\.\d{1,3})/gi)];
      if (cgpaMatches.length > 0) {
        const val = parseFloat(cgpaMatches[cgpaMatches.length - 1][1]);
        if (Number.isFinite(val) && val >= 0 && val <= 4.0) {
          result.prevCGPA = val;
        }
      }

      const crMatches = [...clean.matchAll(/Cr\.?\s*(?:Hours\s*)?Earned\s*[:=]?\s*(\d{1,3}(?:\.\d+)?)/gi)];
      if (crMatches.length > 0) {
        const val = parseFloat(crMatches[crMatches.length - 1][1]);
        if (Number.isFinite(val) && val >= 0 && val <= 300) {
          result.prevCredits = val;
        }
      } else {
        const completedMatches = [...clean.matchAll(/Earned\s*Credits?\s*[:=]?\s*(\d{1,3}(?:\.\d+)?)/gi)];
        if (completedMatches.length > 0) {
          const val = parseFloat(completedMatches[completedMatches.length - 1][1]);
          if (Number.isFinite(val) && val >= 0 && val <= 300) {
            result.prevCredits = val;
          }
        }
      }
    };

    try {
      if (typeof DOMParser !== 'undefined') {
        const doc = new DOMParser().parseFromString(htmlString, 'text/html');
        // Extract course code -> credit hours from transcript rows
        const rows = doc.querySelectorAll('table tr');
        rows.forEach((tr) => {
          const cells = Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim());
          if (cells.length >= 3) {
            const codeMatch = cells[0].match(/^([A-Z]{2,4}\s*-?\s*\d{3,4})$/i);
            if (codeMatch) {
              const normCode = codeMatch[1].replace(/\s|-/g, '').toUpperCase();
              for (let i = 1; i < Math.min(cells.length, 5); i++) {
                if (/^[0-6](?:\.0+)?$/.test(cells[i])) {
                  result.courseCreditsMap[normCode] = parseFloat(cells[i]);
                  break;
                }
              }
            }
          }
        });
        extractFromText(doc.body ? doc.body.textContent || '' : htmlString);
      } else {
        // Regex fallback for Node.js tests
        const stripped = htmlString.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
        const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
        let rowMatch;
        while ((rowMatch = rowRegex.exec(stripped)) !== null) {
          const cells = [];
          const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
          let tdMatch;
          while ((tdMatch = tdRegex.exec(rowMatch[1])) !== null) {
            cells.push(tdMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
          }
          if (cells.length >= 3) {
            const codeMatch = cells[0].match(/^([A-Z]{2,4}\s*-?\s*\d{3,4})$/i);
            if (codeMatch) {
              const normCode = codeMatch[1].replace(/\s|-/g, '').toUpperCase();
              for (let i = 1; i < Math.min(cells.length, 5); i++) {
                if (/^[0-6](?:\.0+)?$/.test(cells[i])) {
                  result.courseCreditsMap[normCode] = parseFloat(cells[i]);
                  break;
                }
              }
            }
          }
        }
        const plainText = stripped.replace(/<[^>]+>/g, ' ');
        extractFromText(plainText);
      }
    } catch (_) {
      // Never throw on unexpected HTML
    }

    return result;
  }

  return {
    FAST_GRADE_SCALE,
    EXTRA_GRADES,
    clamp,
    marksToGrade,
    gradeToPoints,
    gradeToTier,
    guessDefaultCreditHours,
    calculateCategoryStats,
    calculateCourseTotals,
    calculateSGPA,
    calculateCGPA,
    parseTranscriptHtml,
  };
});
