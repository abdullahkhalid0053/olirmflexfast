# olirmflexfast

A Manifest V3 browser extension for **FAST-NUCES Flex Student Marks** (`https://flexstudent.nu.edu.pk/Student/StudentMarks`).

## Features

Your native Flex **Marks** page stays completely untouched. All extension features live inside a dedicated **`GPA & Results`** option added right below **Marks** in Flex's left sidebar (visible on every Flex page):

1. **Per-Course Total Absolutes & Class Average**
   - Displays every course as a clean card with **Total Absolutes** (`obtained / evaluated weightage` + `%`), **Class Average Absolutes** with a `+X.XX above avg` / `-X.XX below avg` badge, a visual pace comparison bar, and category breakdown chips.
   - Reconciles Flex's truncated `totalColweightage` quirk (e.g., `3.33 + 3.33 + 3.33 = 9.99` displayed by Flex as `9`) and detects Best-of-N drop policies automatically.

2. **Interactive What-If Marks Simulator**
   - Expand **What-If ▾** inside any course card to adjust category absolutes, drag the **Remaining Weightage** slider, or pick a custom letter grade.
   - All changes sync bi-directionally with the **SGPA & CGPA Calculator** directly below.

3. **SGPA & CGPA Calculator**
   - Lists all enrolled courses with editable Credit Hours (auto-estimated: Labs = 1, Humanities = 2, Sirat/Quran = 1, Core = 3) saved per semester automatically.
   - Supports **Pace Projection (%)** vs **Earned So Far (Raw)** modes.
   - **Semester > 1 Mode**: Toggle to enter `Previous CGPA` and `Completed Credit Hours`, replace prior grades on **repeated/improved courses**, or click **Auto-fill from Transcript** (read-only same-origin fetch using your active Flex session).
   - Follows the **FAST-NUCES 4.00 Absolute Grading Scale** with nearest-integer rounding (e.g., `81.5% → 82% A-`).

## Privacy

- 100% client-side and open source — zero external servers, zero analytics, zero tracking.
- Only accesses `https://flexstudent.nu.edu.pk/*` (solely to display the calculator on `/Student/StudentMarks` and support the optional user-triggered **Auto-fill from Transcript** button).
- Credit hours and CGPA settings are stored locally via `chrome.storage.local`.

## Installation (Chrome / Edge / Brave)

1. Download **`olirmflexfast-v1.0.0.zip`** from [Releases](https://github.com/abdullahkhalid0053/olirmflexfast/releases/latest) and extract it to a folder.
2. Open your browser's extensions page:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the extracted folder (the one containing `manifest.json`).
5. Open or refresh `https://flexstudent.nu.edu.pk/Student/StudentMarks`.

## Development & Testing

Run the unit test suite with Node.js:
```powershell
node tests/grading.test.js
```

You can also open `tests/mock-flex-page.html` directly in a browser to preview and interact with the extension on a simulated Flex Student Marks DOM (including `MT1003`, `CS1002` rounding quirk, `CL1000` lab, and `SS1019` 0-weightage courses).

## License

[MIT](LICENSE)
