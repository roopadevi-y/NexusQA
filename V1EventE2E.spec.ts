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

  const acknowledgeButton = page.getByRole('button', { name: /Acknowledge/i }).first();
  if (await acknowledgeButton.isVisible().catch(() => false)) {
    await acknowledgeButton.click();
  } else {
    const visibleAcknowledgeButton = page.locator('button:visible').filter({ hasText: /Acknowledge/i }).first();
    if (await visibleAcknowledgeButton.isVisible().catch(() => false)) {
      await visibleAcknowledgeButton.click();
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
  const firstResultRow = page.locator('table tbody tr:visible').filter({ hasNotText: 'No matching records found' }).first();
  await expect(firstResultRow).toBeVisible();
  const firstAlertInRow = firstResultRow.locator('.ClickAlert').first();
  await expect(firstAlertInRow).toBeVisible();
  await firstAlertInRow.click();
  // If the alert/incident status in CAD View is 'New', open Create Incident tab
  try {
    const statusTextLocator = page.locator(
      'xpath=//label[normalize-space()="Status"]/following-sibling::*[1] | //td[normalize-space()="Status"]/following-sibling::td[1]'
    ).first();
    const statusText = (await statusTextLocator.innerText().catch(() => '')).trim();
    if (statusText && /new/i.test(statusText)) {
      await page.locator('#detailsTab').getByText('Create Incident').click();
    }
  } catch {
    // ignore if status element not present
  }
  const createIncidentTab = page.locator('#detailsTab').getByText('Create Incident').first();
  const createIncidentRoleTab = page.getByRole('tab', { name: /Create Incident/i }).first();
  const sopTab = page.getByRole('tab', { name: 'SOP' });

  if (await createIncidentTab.isVisible().catch(() => false)) {
    await createIncidentTab.click();
  } else if (await createIncidentRoleTab.isVisible().catch(() => false)) {
    await createIncidentRoleTab.click();
  } else {
    // In some runs this tab appears slightly late; retry once before SOP.
    const delayedCreateIncidentTab = page.locator('#detailsTab').getByText('Create Incident').first();
    if (await delayedCreateIncidentTab.isVisible({ timeout: 2000 }).catch(() => false)) {
      await delayedCreateIncidentTab.click();
    }
  }

  await expect(sopTab).toBeVisible({ timeout: 10000 });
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