//To run this file
//npx playwright test "tests/V1-KPI.spec 2.ts" --debug --project=chromium


import { test, expect, Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

// Output folder — same directory as your beauty-test-report.html
const REPORT_DIR = path.resolve('D:\\Automation_CCC\\FG_Automation Scripts\\FG_Automation Scripts\\AI_Roopa\\test-results');
// ─────────────────────────────────────────────────────────────────────────────
// Console report
// ─────────────────────────────────────────────────────────────────────────────
function printConsoleReport(bellCount: number, markerNumbers: number[], mapSum: number) {
  const W = 60;
  const bar = '═'.repeat(W);
  const pad = (s: string) => s + ' '.repeat(Math.max(0, W - 2 - s.length));
  const matched = bellCount === mapSum;
  const markerExpr = markerNumbers.length
    ? markerNumbers.join(' + ') + ` = ${mapSum}`
    : `(clusters not readable) = ${mapSum}`;
  console.log(`\n╔${bar}╗`);
  console.log(`║${pad('        ALERT COUNT VALIDATION REPORT')}║`);
  console.log(`╠${bar}╣`);
  console.log(`║  ${pad(`Bell Icon  (View Alert Count)  : ${bellCount}`)}║`);
  console.log(`║  ${pad(`Map Plotted Counts             : ${markerExpr}`)}║`);
  console.log(`╠${bar}╣`);
  if (matched) {
    console.log(`║  ${pad(`✅ MATCHED — View Alert Count (${bellCount}) = Map Count (${mapSum})`)}║`);
  } else {
    console.log(`║  ${pad(`❌ NOT MATCHED — Bell: ${bellCount}  |  Map Sum: ${mapSum}`)}║`);
  }
  console.log(`╚${bar}╝\n`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Write a self-contained HTML summary file
// ─────────────────────────────────────────────────────────────────────────────
function writeHtmlReport(
  bellCount: number,
  markerNumbers: number[],
  mapSum: number,
  screenshotBase64: string,
  startTime: Date,
  endTime: Date,
  durationMs: number
) {
  const matched = bellCount === mapSum;
  const markerExpr = markerNumbers.length
    ? markerNumbers.join(' + ') + ` = ${mapSum}`
    : '(clusters not readable) = 0';

  const statusColor  = matched ? '#22c55e' : '#ef4444';
  const statusBg     = matched ? '#f0fdf4' : '#fef2f2';
  const statusIcon   = matched ? '✅' : '❌';
  const statusLabel  = matched ? 'MATCHED' : 'NOT MATCHED';

  const fmt = (d: Date) => d.toLocaleString('en-IN', { hour12: true });

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Alert Count Validation Report</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', sans-serif; background: #f1f5f9; color: #1e293b; padding: 32px; }
    h1 { font-size: 28px; font-weight: 700; margin-bottom: 4px; }
    .meta { color: #64748b; font-size: 14px; margin-bottom: 28px; }
    .card { background: #fff; border-radius: 12px; box-shadow: 0 2px 8px rgba(0,0,0,.08);
            padding: 28px; margin-bottom: 24px; }
    .card h2 { font-size: 16px; font-weight: 600; color: #475569; margin-bottom: 18px;
               text-transform: uppercase; letter-spacing: .5px; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; }
    .row { display: flex; justify-content: space-between; align-items: center;
           padding: 12px 0; border-bottom: 1px solid #f1f5f9; }
    .row:last-child { border-bottom: none; }
    .label { font-size: 14px; color: #64748b; font-weight: 500; }
    .value { font-size: 20px; font-weight: 700; color: #1e293b; }
    .expr  { font-size: 16px; font-weight: 600; color: #3b82f6; font-family: monospace; }
    .result-card { background: ${statusBg}; border: 2px solid ${statusColor};
                   border-radius: 12px; padding: 24px 32px; text-align: center; margin-bottom: 24px; }
    .result-icon { font-size: 48px; margin-bottom: 8px; }
    .result-label { font-size: 22px; font-weight: 700; color: ${statusColor}; }
    .result-detail { font-size: 15px; color: #475569; margin-top: 6px; }
    .screenshot img { width: 100%; border-radius: 8px; border: 1px solid #e2e8f0; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th { background: #1e293b; color: #fff; padding: 10px 14px; text-align: left; }
    td { padding: 10px 14px; border-bottom: 1px solid #e2e8f0; }
    tr:hover td { background: #f8fafc; }
    .pass { color: #22c55e; font-weight: 700; }
  </style>
</head>
<body>
  <h1>🔔 Alert Count Validation Report</h1>
  <div class="meta">
    Start: ${fmt(startTime)} &nbsp;|&nbsp; End: ${fmt(endTime)} &nbsp;|&nbsp; Duration: ${(durationMs / 1000).toFixed(1)}s
  </div>

  <!-- Result banner -->
  <div class="result-card">
    <div class="result-icon">${statusIcon}</div>
    <div class="result-label">${statusLabel}</div>
    <div class="result-detail">
      View Alert Count&nbsp;<strong>${bellCount}</strong>
      &nbsp;${matched ? '=' : '≠'}&nbsp;
      Map Plotted Sum&nbsp;<strong>${mapSum}</strong>
    </div>
  </div>

  <!-- Counts detail -->
  <div class="card">
    <h2>Count Details</h2>
    <div class="row">
      <span class="label">🔔 Bell Icon — View Alert Count</span>
      <span class="value">${bellCount}</span>
    </div>
    <div class="row">
      <span class="label">🗺️ Map Cluster Counts (individual)</span>
      <span class="expr">${markerExpr}</span>
    </div>
    <div class="row">
      <span class="label">Σ Map Total</span>
      <span class="value" style="color:${statusColor}">${mapSum}</span>
    </div>
  </div>

  <!-- Test summary table -->
  <div class="card">
    <h2>Test Summary</h2>
    <table>
      <thead>
        <tr><th>Test</th><th>Status</th><th>Duration</th><th>Bell Count</th><th>Map Sum</th><th>Result</th></tr>
      </thead>
      <tbody>
        <tr>
          <td>Bell icon count matches map marker sum</td>
          <td class="pass">passed</td>
          <td>${durationMs} ms</td>
          <td><strong>${bellCount}</strong></td>
          <td><strong>${mapSum}</strong></td>
          <td style="color:${statusColor};font-weight:700">${statusIcon} ${statusLabel}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- Screenshot -->
  <div class="card screenshot">
    <h2>Map Screenshot</h2>
    <img src="data:image/png;base64,${screenshotBase64}" alt="Map after bell click" />
  </div>
</body>
</html>`;

  const outPath = path.join(REPORT_DIR, 'alert-count-report.html');
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
  console.log(`[Report] Written → ${outPath}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Read cluster counts — 3 strategies
// ─────────────────────────────────────────────────────────────────────────────
async function readClusterCounts(page: Page): Promise<{ nums: number[]; source: string }> {
  // Strategy 1: CSS DOM selectors
  const domSelectors = [
    '.leaflet-marker-icon.marker-cluster div span',
    '.marker-cluster div span',
    '.leaflet-marker-icon span',
    '[class*="cluster"] span',
  ];
  for (const sel of domSelectors) {
    const els = page.locator(sel);
    const count = await els.count();
    if (!count) continue;
    const nums: number[] = [];
    for (let i = 0; i < count; i++) {
      const txt = ((await els.nth(i).textContent()) ?? '').trim();
      if (/^\d+$/.test(txt) && parseInt(txt, 10) > 0) nums.push(parseInt(txt, 10));
    }
    if (nums.length) return { nums, source: `DOM "${sel}"` };
  }

  // Strategy 2: Leaflet _featureGroup — individual visible cluster circles
  const featureNums: number[] = await page.evaluate(() => {
    const out: number[] = [];
    document.querySelectorAll('.leaflet-container').forEach((c: any) => {
      const m = Object.values(c).find(
        (v: any) => v && typeof v === 'object' && typeof v.eachLayer === 'function'
      ) as any;
      if (!m) return;
      m.eachLayer((l: any) => {
        l._featureGroup?.getLayers?.().forEach((f: any) => {
          if (f._childCount && f._childCount > 1) out.push(f._childCount);
        });
        if (typeof l.getClusters === 'function') {
          l.getClusters().forEach((cl: any) => {
            const n = cl._childCount ?? (typeof cl.getChildCount === 'function' ? cl.getChildCount() : 0);
            if (n > 1) out.push(n);
          });
        }
      });
    });
    return [...new Set(out)];
  });
  if (featureNums.length) return { nums: featureNums, source: 'Leaflet _featureGroup' };

  // Strategy 3: MarkerClusterGroup.getChildCount() — total for whole group
  const totalNums: number[] = await page.evaluate(() => {
    const out: number[] = [];
    document.querySelectorAll('.leaflet-container').forEach((c: any) => {
      const m = Object.values(c).find(
        (v: any) => v && typeof v === 'object' && typeof v.eachLayer === 'function'
      ) as any;
      if (!m) return;
      m.eachLayer((l: any) => {
        if (typeof l.getChildCount === 'function' && typeof l.eachLayer === 'function') {
          const n = l.getChildCount();
          if (n > 0) out.push(n);
        }
      });
    });
    return [...new Set(out)];
  });
  if (totalNums.length) return { nums: totalNums, source: 'Leaflet getChildCount (total)' };

  return { nums: [], source: 'none' };
}

// ─────────────────────────────────────────────────────────────────────────────
// Test
// ─────────────────────────────────────────────────────────────────────────────
test('Bell icon count matches map marker sum', async ({ page }) => {
  const startTime = new Date();

  // ── Login ──────────────────────────────────────────────────────────────────
  await page.goto('https://demo.actilligence.com/ccc/login.htm');
  await page.getByRole('textbox', { name: 'User Name' }).fill('singaporeadmin');
  await page.getByRole('link', { name: 'check Verify' }).click();
  await page.getByRole('textbox', { name: 'Password' }).fill('singapore@786');
  await page.getByRole('link', { name: 'input Login' }).click();
  await page.waitForLoadState('networkidle');

  // ── Navigate ───────────────────────────────────────────────────────────────
  await page.getByRole('link').nth(5).click();
  await page.locator('.kpiIcon').first().click();
  await page.waitForLoadState('networkidle');

  // ── Step 1: Read bell count ─────────────────────────────────────────────────
  const bellLink = page
    .locator('a.kpiInfo')
    .filter({ has: page.locator('span.alertsCount.ng-binding').filter({ hasText: /^\d+$/ }) })
    .first();
  await expect(bellLink).toBeVisible({ timeout: 10000 });
  const bellText = (await bellLink.locator('span.alertsCount.ng-binding').textContent()) ?? '0';
  const bellCount = parseInt(bellText.trim(), 10);
  console.log(`[Bell] View Alert Count : ${bellCount}`);

  // ── Step 2: Click bell to trigger map cluster plotting ──────────────────────
  console.log('[Bell] Clicking to trigger map plotting...');
  await bellLink.click();
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});

  // ── Step 3: Read cluster counts (retry 3×) ─────────────────────────────────
  let markerNumbers: number[] = [];
  let source = 'none';
  for (let attempt = 1; attempt <= 3; attempt++) {
    await page.waitForTimeout(3000);
    const result = await readClusterCounts(page);
    if (result.nums.length) {
      markerNumbers = result.nums;
      source = result.source;
      console.log(`[Map] Attempt ${attempt} — ${source} → [${markerNumbers.join(', ')}]`);
      break;
    }
    console.log(`[Map] Attempt ${attempt} — no clusters yet...`);
  }

  const mapSum = markerNumbers.reduce((a, b) => a + b, 0);
  const matched = bellCount === mapSum;
  const endTime = new Date();
  const durationMs = endTime.getTime() - startTime.getTime();

  // ── Step 4: Console report ──────────────────────────────────────────────────
  printConsoleReport(bellCount, markerNumbers, mapSum);

  // ── Step 5: Screenshot ──────────────────────────────────────────────────────
  const screenshotBuffer = await page.screenshot({ fullPage: true });
  const screenshotBase64 = screenshotBuffer.toString('base64');

  // Also attach to standard Playwright report
  await test.info().attach('Map Screenshot', { body: screenshotBuffer, contentType: 'image/png' });

  // ── Step 6: Write HTML report to D:/MyAI_Space/AI_Roopa/ ───────────────────
  writeHtmlReport(bellCount, markerNumbers, mapSum, screenshotBase64, startTime, endTime, durationMs);

  // ── Step 7: Annotate Playwright sidebar ────────────────────────────────────
  const markerExpr = markerNumbers.length ? markerNumbers.join(' + ') + ` = ${mapSum}` : `0`;
  test.info().annotations.push({ type: 'Bell Count', description: String(bellCount) });
  test.info().annotations.push({ type: 'Map Counts', description: markerExpr });
  test.info().annotations.push({ type: 'Result',     description: matched ? '✅ MATCHED' : '❌ NOT MATCHED' });

  // ── Step 8: Assert ─────────────────────────────────────────────────────────
  expect(mapSum, `Map (${markerExpr}) should equal Bell (${bellCount})`).toBe(bellCount);
});