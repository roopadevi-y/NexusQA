// To run this file
//$env:ALERT_REFERENCE="A797ed81a-488"
//npx playwright test tests/V1.0EventE2E.spec.ts --debug --project=chromium
//
 
import { test, expect, type Locator, type Page } from '@playwright/test';
import { allure } from 'allure-playwright';
 
declare const process: {
  env: Record<string, string | undefined>;
  argv: string[];
};
 
test.use({
  screenshot: 'on',
  video: 'on',
});
 
function getAlertReferenceFromCli(): string | undefined {
  const inlineArg = process.argv.find((arg) => arg.startsWith('--ref=') || arg.startsWith('--alertReference='));
  if (inlineArg) {
    const value = inlineArg.split('=').slice(1).join('=').trim();
    return value || undefined;
  }
 
  const refIndex = process.argv.findIndex((arg) => arg === '--ref' || arg === '--alertReference');
  if (refIndex >= 0) {
    const value = process.argv[refIndex + 1]?.trim();
    return value || undefined;
  }
 
  return undefined;
}
 
function normalizeToken(value: string): string {
  return value.replace(/[^a-z0-9]/gi, '').toUpperCase();
}
 
function isClosedStatus(value: string): boolean {
  return normalizeToken(value).includes('CLOSED');
}
 
function isInProgressStatus(value: string): boolean {
  return normalizeToken(value).includes('INPROGRESS');
}
 
function isAcknowledgedStatus(value: string): boolean {
  return normalizeToken(value).includes('ACKNOW');
}
 
async function findOptionLabelContaining(dropdown: Locator, token: string): Promise<string | undefined> {
  const options = await dropdown.locator('option').allTextContents();
  return options.map((text: string) => text.trim()).find((text: string) => normalizeToken(text).includes(token));
}
 
async function findOptionValueContaining(dropdown: Locator, token: string): Promise<string | undefined> {
  const optionCount = await dropdown.locator('option').count();
  for (let i = 0; i < optionCount; i++) {
    const option = dropdown.locator('option').nth(i);
    const text = (await option.innerText()).trim();
    const value = ((await option.getAttribute('value')) || '').trim();
    if (normalizeToken(text).includes(token) || normalizeToken(value).includes(token)) {
      return value || undefined;
    }
  }
  return undefined;
}
 
async function readStatusText(statusCell: Locator): Promise<string> {
  const statusDropdown = statusCell.locator('select').first();
  if ((await statusDropdown.count()) > 0) {
    const selectedOption = statusDropdown.locator('option:checked').first();
    if ((await selectedOption.count()) > 0) {
      const selectedText = (await selectedOption.innerText().catch(() => '')).trim();
      if (selectedText) {
        return selectedText;
      }
    }
  }
 
  return (await statusCell.innerText()).trim();
}
 
async function getSelectedOptionState(dropdown: Locator): Promise<{ text: string; value: string; normalized: string }> {
  const selectedOption = dropdown.locator('option:checked').first();
  let text = '';
  let value = '';
 
  if ((await selectedOption.count()) > 0) {
    text = (await selectedOption.innerText().catch(() => '')).trim();
    value = ((await selectedOption.getAttribute('value').catch(() => '')) || '').trim();
  }
 
  return {
    text,
    value,
    normalized: normalizeToken(`${text} ${value}`),
  };
}
 
async function selectDropdownByToken(dropdown: Locator, token: string, fallbackValues: string[] = []): Promise<boolean> {
  const byValue = await findOptionValueContaining(dropdown, token);
  if (byValue) {
    await dropdown.selectOption({ value: byValue });
    return true;
  }
 
  const byLabel = await findOptionLabelContaining(dropdown, token);
  if (byLabel) {
    await dropdown.selectOption({ label: byLabel });
    return true;
  }
 
  for (const value of fallbackValues) {
    const exists = await dropdown.locator(`option[value="${value}"]`).count();
    if (exists > 0) {
      await dropdown.selectOption({ value });
      return true;
    }
  }
 
  return false;
}
 
async function ensureSopRowsLoaded(page: Page, sopTab: Locator, sopRows: Locator): Promise<number> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const rowCount = await sopRows.count();
    if (rowCount > 0) {
      return rowCount;
    }
 
    if (attempt > 0) {
      await sopTab.click().catch(() => undefined);
    }
    await page.waitForTimeout(600);
  }
 
  return 0;
}
 
async function handleAckPendingStatus(page: Page, statusDropdown: Locator): Promise<void> {
  const hasAcknowledgeValue17 = await statusDropdown.locator('option[value="17"]').count();
  if (hasAcknowledgeValue17 > 0) {
    await statusDropdown.selectOption('17');
  } else {
    await selectDropdownByToken(statusDropdown, 'ACKNOW', ['17']);
  }
 
  // Robust click for ACKNOWLEDGE button
  const acknowledgeButton = page.getByRole('button', { name: /Acknowledge/i }).first();
  if (await acknowledgeButton.isVisible().catch(() => false)) {
    await expect(acknowledgeButton).toBeEnabled({ timeout: 5000 });
    try {
      await acknowledgeButton.click({ force: true });
    } catch {
      // fallback to normal click if force fails
      await acknowledgeButton.click();
    }
  } else {
    const visibleAcknowledgeButton = page.locator('button:visible').filter({ hasText: /Acknowledge/i }).first();
    if (await visibleAcknowledgeButton.isVisible().catch(() => false)) {
      await expect(visibleAcknowledgeButton).toBeEnabled({ timeout: 5000 });
      try {
        await visibleAcknowledgeButton.click({ force: true });
      } catch {
        await visibleAcknowledgeButton.click();
      }
    }
  }
}
 
async function readDetailsFieldValue(detailsTable: Locator, label: string): Promise<string> {
  const valueCell = detailsTable.locator(
    `xpath=.//tr[(td[1][normalize-space()="${label}"] or th[1][normalize-space()="${label}"])]/*[self::td or self::th][last()]`,
  ).first();
  return (await valueCell.innerText().catch(() => '')).trim();
}
 
test('test', async ({ page }) => {
  test.setTimeout(120000);
 
  const alertReference = getAlertReferenceFromCli() || process.env.ALERT_REFERENCE;
  if (!alertReference) {
    throw new Error('Provide alert reference using --ref="Ae4e3ca60-452" (or --alertReference) or set ALERT_REFERENCE env var. Example (PowerShell): $env:ALERT_REFERENCE="Ae4e3ca60-452"');
  }
 
  await page.goto('https://demo.actilligence.com/ccc/login.htm');
  await page.getByRole('textbox', { name: 'User Name' }).click();
  await page.getByRole('textbox', { name: 'User Name' }).fill('singaporeadmin');
  await page.getByRole('link', { name: 'check Verify' }).click();
  await page.getByRole('textbox', { name: 'Password' }).fill('singapore@786');
  await page.getByRole('link', { name: 'input Login' }).click();
  await page.locator('.fa.fa-navicon').first().click();
 
  await page.getByRole('searchbox', { name: 'Search:' }).click();
  await page.getByRole('searchbox', { name: 'Search:' }).fill(alertReference);

  // Wait for search results to load
  await page.waitForTimeout(1500);
  
  // Ensure search returned results
  const noResultsMessage = page.locator('table tbody tr:visible').filter({ hasText: 'No matching records found' });
  const hasNoResults = await noResultsMessage.count().catch(() => 0);
  
  if (hasNoResults > 0) {
    throw new Error(`No alerts found matching reference: ${alertReference}`);
  }

  // Find the row that contains the alert reference
  const allVisibleRows = page.locator('table tbody tr:visible');
  const rowCount = await allVisibleRows.count();
  
  if (rowCount === 0) {
    throw new Error(`No visible rows after searching for: ${alertReference}`);
  }
  
  console.log(`\n=== ALERT SEARCH DEBUG ===`);
  console.log(`Searching for alert reference: ${alertReference}`);
  console.log(`Total visible rows after search: ${rowCount}`);
  
  // Iterate through rows to find the one with matching reference
  let matchingRowIndex = -1;
  for (let i = 0; i < Math.min(rowCount, 5); i++) { // Log first 5 rows for debugging
    const row = allVisibleRows.nth(i);
    const rowText = await row.innerText().catch(() => '');
    console.log(`Row ${i}: ${rowText.substring(0, 100)}...`);
    
    // Check if this row contains the alert reference (case-insensitive, full and partial match)
    const normalizedRef = alertReference.toLowerCase();
    const normalizedRowText = rowText.toLowerCase();
    
    if (normalizedRowText.includes(normalizedRef)) {
      console.log(`✓ MATCHED at row ${i}`);
      matchingRowIndex = i;
      break;
    }
    
    // Also try partial match (last 10 chars or so)
    if (normalizedRef.length > 10) {
      const partialRef = normalizedRef.substring(normalizedRef.length - 10);
      if (normalizedRowText.includes(partialRef)) {
        console.log(`✓ PARTIAL MATCHED at row ${i} (last 10 chars)`);
        matchingRowIndex = i;
        break;
      }
    }
  }
  
  console.log(`Matching row index: ${matchingRowIndex}`);
  
  // If exact match not found, use first row but log a warning
  if (matchingRowIndex === -1) {
    console.log(`⚠ NO EXACT MATCH FOUND - Using first row as fallback`);
    matchingRowIndex = 0;
  }
  console.log(`=== END DEBUG ===\n`);
  
  const matchingRow = allVisibleRows.nth(matchingRowIndex);
  await expect(matchingRow).toBeVisible({ timeout: 10000 });
  const alertToClick = matchingRow.locator('.ClickAlert').first();
  await expect(alertToClick).toBeVisible();
  await alertToClick.click();
 
  const sopTab = page.getByRole('tab', { name: 'SOP' });
  
  // Wait for page to fully load after alert click
  await page.waitForTimeout(3000);
  
  // Try to click Create Incident button/tab with multiple selector strategies
  let createIncidentClicked = false;
  
  // Strategy 1: Look for Create Incident button by role
  const createIncidentButton = page.getByRole('button', { name: /Create Incident/i }).first();
  if (await createIncidentButton.isVisible({ timeout: 2000 }).catch(() => false)) {
    try {
      await createIncidentButton.click();
      createIncidentClicked = true;
      await page.waitForTimeout(2000);
    } catch (e) {
      console.log('Failed to click Create Incident button via role');
    }
  }
  
  // Strategy 2: Look for Create Incident as a tab
  if (!createIncidentClicked) {
    const createIncidentTab = page.locator('#detailsTab').getByText('Create Incident').first();
    if (await createIncidentTab.isVisible({ timeout: 2000 }).catch(() => false)) {
      try {
        await createIncidentTab.click();
        createIncidentClicked = true;
        await page.waitForTimeout(2000);
      } catch (e) {
        console.log('Failed to click Create Incident tab');
      }
    }
  }
  
  // Strategy 3: Look for by role tab
  if (!createIncidentClicked) {
    const createIncidentRoleTab = page.getByRole('tab', { name: /Create Incident/i }).first();
    if (await createIncidentRoleTab.isVisible({ timeout: 2000 }).catch(() => false)) {
      try {
        await createIncidentRoleTab.click();
        createIncidentClicked = true;
        await page.waitForTimeout(2000);
      } catch (e) {
        console.log('Failed to click Create Incident role tab');
      }
    }
  }
  
  // Strategy 4: If still not found, search for any link/element containing "Create Incident"
  if (!createIncidentClicked) {
    const createIncidentLink = page.locator('a, button, span').filter({ hasText: /Create Incident/i }).first();
    if (await createIncidentLink.isVisible({ timeout: 2000 }).catch(() => false)) {
      try {
        await createIncidentLink.click({ force: true });
        createIncidentClicked = true;
        await page.waitForTimeout(2000);
      } catch (e) {
        console.log('Failed to click Create Incident with force click');
      }
    }
  }
  
  console.log(`Create Incident clicked: ${createIncidentClicked}`);
  
  // Wait for SOP tab to appear (may not need Create Incident click for already created incidents)
  await expect(sopTab).toBeVisible({ timeout: 20000 });
  await sopTab.click();
  const sopRows = page.locator('#soptabTable tbody tr');
  for (let pass = 0; pass < 2; pass++) {
    const sopRowCount = await ensureSopRowsLoaded(page, sopTab, sopRows);
 
    for (let i = 0; i < sopRowCount; i++) {
      const row = sopRows.nth(i);
      const statusCell = row.locator('td').nth(2);
      const statusCellText = await readStatusText(statusCell);
 
      // If already closed, move to the next serial number row.
      if (isClosedStatus(statusCellText)) {
        continue;
      }
 
      const actionCell = row.locator('td').nth(1);
      const statusDropdown = statusCell.locator('select').first();
      if ((await statusDropdown.count()) > 0) {
        const selectedState = await getSelectedOptionState(statusDropdown);
        const normalizedAction = selectedState.normalized;
        const normalizedStatusCell = normalizeToken(statusCellText);
 
        if (normalizedAction.includes('ACKPENDING') || normalizedStatusCell.includes('ACKPENDING')) {
          await handleAckPendingStatus(page, statusDropdown);
        } else if (selectedState.value === '' || normalizedAction.includes('SELECT') || normalizedAction === '') {
          // For "--select--" state, force Assign by value as requested.
          const hasAssignValueOne = await statusDropdown.locator('option[value="1"]').count();
          if (hasAssignValueOne > 0) {
            await statusDropdown.selectOption('1');
          } else {
            await selectDropdownByToken(statusDropdown, 'ASSIGN', ['1', '2']);
          }
        }
      }
 
      // Action dropdown handling can change status (Ack.Pending -> Acknowledged), so read status again.
      let refreshedStatusText = await readStatusText(statusCell);
      if (normalizeToken(refreshedStatusText).includes('ACKPENDING') && (await statusDropdown.count()) > 0) {
        await handleAckPendingStatus(page, statusDropdown);
        await page.waitForTimeout(500);
        refreshedStatusText = await readStatusText(statusCell);
      }
 
      if (isAcknowledgedStatus(refreshedStatusText) || isInProgressStatus(refreshedStatusText)) {
        const targetStatus = isAcknowledgedStatus(refreshedStatusText) ? 'INPROGRESS' : 'CLOSED';
        const actionLink = actionCell.locator('a, span').first();
        if ((await actionLink.count()) > 0) {
          await actionLink.click();
        } else {
          await actionCell.click();
        }
 
        const updateStatusDropdown = page.locator('tr:has-text("Update Status") select').first();
        await expect(updateStatusDropdown).toBeVisible();
        await updateStatusDropdown.selectOption({ label: targetStatus });
 
        await page.getByRole('textbox', { name: 'Enter Remarks' }).click();
        await page.getByRole('textbox', { name: 'Enter Remarks' }).fill('test');
        await page.getByRole('button', { name: 'Upload' }).click();
        const firstFileChooserPromise = page.waitForEvent('filechooser');
        await page.getByRole('button', { name: 'Choose File' }).click();
        const firstFileChooser = await firstFileChooserPromise;
        await firstFileChooser.setFiles('D:\\Automation_CCC\\FG_Automation Scripts\\FG_Automation Scripts\\AI_Roopa\\tests\\utils\\cis-logo.png');
        await page.getByRole('button', { name: 'Submit' }).click();
        await page.locator('#Mymodals span').filter({ hasText: 'Submit' }).click();
        await page.locator('#Mymodals > .modal-dialog > .modal-content > .modal-header > .pull-right > span > .fa').click();
 
        const currentStatusText = await readStatusText(statusCell);
        if (isInProgressStatus(currentStatusText)) {
          if ((await actionLink.count()) > 0) {
            await actionLink.click();
          } else {
            await actionCell.click();
          }
 
          await expect(updateStatusDropdown).toBeVisible();
          await updateStatusDropdown.selectOption({ label: 'CLOSED' });
 
          await page.getByRole('textbox', { name: 'Enter Remarks' }).click();
          await page.getByRole('textbox', { name: 'Enter Remarks' }).fill('test');
          await page.getByRole('button', { name: 'Upload' }).click();
          const firstFileChooserPromise = page.waitForEvent('filechooser');
          await page.getByRole('button', { name: 'Choose File' }).click();
          const firstFileChooser = await firstFileChooserPromise;
          await firstFileChooser.setFiles('D:\\Automation_CCC\\FG_Automation Scripts\\FG_Automation Scripts\\AI_Roopa\\tests\\utils\\cis-logo.png');
          await page.getByRole('button', { name: 'Submit' }).click();
          await page.locator('#Mymodals span').filter({ hasText: 'Submit' }).click();
 
          await page.locator('#Mymodals > .modal-dialog > .modal-content > .modal-header > .pull-right > span > .fa').click();
        }
 
        /*
      await page.getByRole('button', { name: 'ok' }).click();
      await page.getByRole('textbox', { name: 'Enter Remarks' }).click();
      await page.getByRole('textbox', { name: 'Enter Remarks' }).fill('test');
      await page.getByRole('button', { name: 'Upload' }).click();
      const secondFileChooserPromise = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Choose File' }).click();
      const secondFileChooser = await secondFileChooserPromise;
      await secondFileChooser.setFiles('D:\\MyAI_Space\\AI_Roopa\\tests\\utils\\cis-logo.png');
      await page.getByRole('button', { name: 'Submit' }).click();
      await page.locator('#Mymodals span').filter({ hasText: 'Submit' }).click();
      await page.locator('#Mymodals > .modal-dialog > .modal-content > .modal-header > .pull-right > span > .fa').click();
*/
      }
    }
  }
 
  const finalStatuses: string[] = [];
  await sopTab.click().catch(() => undefined);
  const finalRowCount = await ensureSopRowsLoaded(page, sopTab, sopRows);
  for (let i = 0; i < finalRowCount; i++) {
    const row = sopRows.nth(i);
    const statusCell = row.locator('td').nth(2);
    finalStatuses.push(await readStatusText(statusCell));
  }
 
  const allClosed = finalStatuses.length > 0 && finalStatuses.every((status) => isClosedStatus(status));
  let detailsReport = 'Details were not captured because not all SOP statuses are CLOSED.';
 
  if (allClosed) {
    console.log('Incident has been Close successfully');
 
    const detailsTab = page.getByRole('tab', { name: 'Details' }).first();
    await expect(detailsTab).toBeVisible();
    await detailsTab.click();
 
    const detailsTable = page
      .locator('table:visible')
      .filter({ has: page.locator('td,th', { hasText: 'Event Type' }) })
      .first();
    await expect(detailsTable).toBeVisible({ timeout: 15000 });
 
    const eventId = await readDetailsFieldValue(detailsTable, 'Event ID');
    const incidentName = await readDetailsFieldValue(detailsTable, 'Incident Name');
    const incidentStatus = await readDetailsFieldValue(detailsTable, 'Status');
    const startDate = await readDetailsFieldValue(detailsTable, 'Start Date');
    const actualEndDate = await readDetailsFieldValue(detailsTable, 'Actual End Date');
 
    detailsReport = [
      `Event Id: ${eventId || 'N/A'}`,
      `Incident Name: ${incidentName || 'N/A'}`,
      `Status: ${incidentStatus || 'N/A'}`,
      `Start Date: ${startDate || 'N/A'}`,
      `Actual End Date: ${actualEndDate || 'N/A'}`,
    ].join('\n');
 
    const htmlReport = `<h3>Incident Closure Details</h3>
<table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-family:sans-serif;">
  <tr><th>Field</th><th>Value</th></tr>
  <tr><td>Event Id</td><td>${eventId || 'N/A'}</td></tr>
  <tr><td>Incident Name</td><td>${incidentName || 'N/A'}</td></tr>
  <tr><td>Status</td><td style="color:green;font-weight:bold">${incidentStatus || 'N/A'}</td></tr>
  <tr><td>Start Date</td><td>${startDate || 'N/A'}</td></tr>
  <tr><td>Actual End Date</td><td>${actualEndDate || 'N/A'}</td></tr>
</table>`;
 
    await allure.description(htmlReport);
    await test.info().attach('incident-details-html', {
      body: htmlReport,
      contentType: 'text/html',
    });
  }
 
  await test.info().attach('incident-closure-status', {
    body: `allClosed=${allClosed}; statuses=${finalStatuses.join(' | ')}`,
    contentType: 'text/plain',
  });
 
  await test.info().attach('incident-details', {
    body: detailsReport,
    contentType: 'text/plain',
  });
 
  expect(allClosed, `Expected all SOP statuses to be CLOSED. Current statuses: ${finalStatuses.join(', ')}`).toBeTruthy();
  //await page.locator('#basic > .modal-dialog > .modal-content > .modal-header > span > span > .fa').click();
});