# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: V1.0EventE2E.spec.ts >> test
- Location: V1.0EventE2E.spec.ts:179:5

# Error details

```
Error: Provide alert reference using --ref="Ae4e3ca60-452" (or --alertReference) or set ALERT_REFERENCE env var. Example (PowerShell): $env:ALERT_REFERENCE="Ae4e3ca60-452"
```

# Test source

```ts
  84  | async function getSelectedOptionState(dropdown: Locator): Promise<{ text: string; value: string; normalized: string }> {
  85  |   const selectedOption = dropdown.locator('option:checked').first();
  86  |   let text = '';
  87  |   let value = '';
  88  |  
  89  |   if ((await selectedOption.count()) > 0) {
  90  |     text = (await selectedOption.innerText().catch(() => '')).trim();
  91  |     value = ((await selectedOption.getAttribute('value').catch(() => '')) || '').trim();
  92  |   }
  93  |  
  94  |   return {
  95  |     text,
  96  |     value,
  97  |     normalized: normalizeToken(`${text} ${value}`),
  98  |   };
  99  | }
  100 |  
  101 | async function selectDropdownByToken(dropdown: Locator, token: string, fallbackValues: string[] = []): Promise<boolean> {
  102 |   const byValue = await findOptionValueContaining(dropdown, token);
  103 |   if (byValue) {
  104 |     await dropdown.selectOption({ value: byValue });
  105 |     return true;
  106 |   }
  107 |  
  108 |   const byLabel = await findOptionLabelContaining(dropdown, token);
  109 |   if (byLabel) {
  110 |     await dropdown.selectOption({ label: byLabel });
  111 |     return true;
  112 |   }
  113 |  
  114 |   for (const value of fallbackValues) {
  115 |     const exists = await dropdown.locator(`option[value="${value}"]`).count();
  116 |     if (exists > 0) {
  117 |       await dropdown.selectOption({ value });
  118 |       return true;
  119 |     }
  120 |   }
  121 |  
  122 |   return false;
  123 | }
  124 |  
  125 | async function ensureSopRowsLoaded(page: Page, sopTab: Locator, sopRows: Locator): Promise<number> {
  126 |   for (let attempt = 0; attempt < 5; attempt++) {
  127 |     const rowCount = await sopRows.count();
  128 |     if (rowCount > 0) {
  129 |       return rowCount;
  130 |     }
  131 |  
  132 |     if (attempt > 0) {
  133 |       await sopTab.click().catch(() => undefined);
  134 |     }
  135 |     await page.waitForTimeout(600);
  136 |   }
  137 |  
  138 |   return 0;
  139 | }
  140 |  
  141 | async function handleAckPendingStatus(page: Page, statusDropdown: Locator): Promise<void> {
  142 |   const hasAcknowledgeValue17 = await statusDropdown.locator('option[value="17"]').count();
  143 |   if (hasAcknowledgeValue17 > 0) {
  144 |     await statusDropdown.selectOption('17');
  145 |   } else {
  146 |     await selectDropdownByToken(statusDropdown, 'ACKNOW', ['17']);
  147 |   }
  148 |  
  149 |   // Robust click for ACKNOWLEDGE button
  150 |   const acknowledgeButton = page.getByRole('button', { name: /Acknowledge/i }).first();
  151 |   if (await acknowledgeButton.isVisible().catch(() => false)) {
  152 |     await expect(acknowledgeButton).toBeEnabled({ timeout: 5000 });
  153 |     try {
  154 |       await acknowledgeButton.click({ force: true });
  155 |     } catch {
  156 |       // fallback to normal click if force fails
  157 |       await acknowledgeButton.click();
  158 |     }
  159 |   } else {
  160 |     const visibleAcknowledgeButton = page.locator('button:visible').filter({ hasText: /Acknowledge/i }).first();
  161 |     if (await visibleAcknowledgeButton.isVisible().catch(() => false)) {
  162 |       await expect(visibleAcknowledgeButton).toBeEnabled({ timeout: 5000 });
  163 |       try {
  164 |         await visibleAcknowledgeButton.click({ force: true });
  165 |       } catch {
  166 |         await visibleAcknowledgeButton.click();
  167 |       }
  168 |     }
  169 |   }
  170 | }
  171 |  
  172 | async function readDetailsFieldValue(detailsTable: Locator, label: string): Promise<string> {
  173 |   const valueCell = detailsTable.locator(
  174 |     `xpath=.//tr[(td[1][normalize-space()="${label}"] or th[1][normalize-space()="${label}"])]/*[self::td or self::th][last()]`,
  175 |   ).first();
  176 |   return (await valueCell.innerText().catch(() => '')).trim();
  177 | }
  178 |  
  179 | test('test', async ({ page }) => {
  180 |   test.setTimeout(120000);
  181 |  
  182 |   const alertReference = getAlertReferenceFromCli() || process.env.ALERT_REFERENCE;
  183 |   if (!alertReference) {
> 184 |     throw new Error('Provide alert reference using --ref="Ae4e3ca60-452" (or --alertReference) or set ALERT_REFERENCE env var. Example (PowerShell): $env:ALERT_REFERENCE="Ae4e3ca60-452"');
      |           ^ Error: Provide alert reference using --ref="Ae4e3ca60-452" (or --alertReference) or set ALERT_REFERENCE env var. Example (PowerShell): $env:ALERT_REFERENCE="Ae4e3ca60-452"
  185 |   }
  186 |  
  187 |   await page.goto('https://demo.actilligence.com/ccc/login.htm');
  188 |   await page.getByRole('textbox', { name: 'User Name' }).click();
  189 |   await page.getByRole('textbox', { name: 'User Name' }).fill('singaporeadmin');
  190 |   await page.getByRole('link', { name: 'check Verify' }).click();
  191 |   await page.getByRole('textbox', { name: 'Password' }).fill('singapore@786');
  192 |   await page.getByRole('link', { name: 'input Login' }).click();
  193 |   await page.locator('.fa.fa-navicon').first().click();
  194 |  
  195 |   await page.getByRole('searchbox', { name: 'Search:' }).click();
  196 |   await page.getByRole('searchbox', { name: 'Search:' }).fill(alertReference);
  197 | 
  198 |   // Wait for search results to load
  199 |   await page.waitForTimeout(1500);
  200 |   
  201 |   // Ensure search returned results
  202 |   const noResultsMessage = page.locator('table tbody tr:visible').filter({ hasText: 'No matching records found' });
  203 |   const hasNoResults = await noResultsMessage.count().catch(() => 0);
  204 |   
  205 |   if (hasNoResults > 0) {
  206 |     throw new Error(`No alerts found matching reference: ${alertReference}`);
  207 |   }
  208 | 
  209 |   // Find the row that contains the alert reference
  210 |   const allVisibleRows = page.locator('table tbody tr:visible');
  211 |   const rowCount = await allVisibleRows.count();
  212 |   
  213 |   if (rowCount === 0) {
  214 |     throw new Error(`No visible rows after searching for: ${alertReference}`);
  215 |   }
  216 |   
  217 |   console.log(`\n=== ALERT SEARCH DEBUG ===`);
  218 |   console.log(`Searching for alert reference: ${alertReference}`);
  219 |   console.log(`Total visible rows after search: ${rowCount}`);
  220 |   
  221 |   // Iterate through rows to find the one with matching reference
  222 |   let matchingRowIndex = -1;
  223 |   for (let i = 0; i < Math.min(rowCount, 5); i++) { // Log first 5 rows for debugging
  224 |     const row = allVisibleRows.nth(i);
  225 |     const rowText = await row.innerText().catch(() => '');
  226 |     console.log(`Row ${i}: ${rowText.substring(0, 100)}...`);
  227 |     
  228 |     // Check if this row contains the alert reference (case-insensitive, full and partial match)
  229 |     const normalizedRef = alertReference.toLowerCase();
  230 |     const normalizedRowText = rowText.toLowerCase();
  231 |     
  232 |     if (normalizedRowText.includes(normalizedRef)) {
  233 |       console.log(`✓ MATCHED at row ${i}`);
  234 |       matchingRowIndex = i;
  235 |       break;
  236 |     }
  237 |     
  238 |     // Also try partial match (last 10 chars or so)
  239 |     if (normalizedRef.length > 10) {
  240 |       const partialRef = normalizedRef.substring(normalizedRef.length - 10);
  241 |       if (normalizedRowText.includes(partialRef)) {
  242 |         console.log(`✓ PARTIAL MATCHED at row ${i} (last 10 chars)`);
  243 |         matchingRowIndex = i;
  244 |         break;
  245 |       }
  246 |     }
  247 |   }
  248 |   
  249 |   console.log(`Matching row index: ${matchingRowIndex}`);
  250 |   
  251 |   // If exact match not found, use first row but log a warning
  252 |   if (matchingRowIndex === -1) {
  253 |     console.log(`⚠ NO EXACT MATCH FOUND - Using first row as fallback`);
  254 |     matchingRowIndex = 0;
  255 |   }
  256 |   console.log(`=== END DEBUG ===\n`);
  257 |   
  258 |   const matchingRow = allVisibleRows.nth(matchingRowIndex);
  259 |   await expect(matchingRow).toBeVisible({ timeout: 10000 });
  260 |   const alertToClick = matchingRow.locator('.ClickAlert').first();
  261 |   await expect(alertToClick).toBeVisible();
  262 |   await alertToClick.click();
  263 |  
  264 |   const sopTab = page.getByRole('tab', { name: 'SOP' });
  265 |   
  266 |   // Wait for page to fully load after alert click
  267 |   await page.waitForTimeout(3000);
  268 |   
  269 |   // Try to click Create Incident button/tab with multiple selector strategies
  270 |   let createIncidentClicked = false;
  271 |   
  272 |   // Strategy 1: Look for Create Incident button by role
  273 |   const createIncidentButton = page.getByRole('button', { name: /Create Incident/i }).first();
  274 |   if (await createIncidentButton.isVisible({ timeout: 2000 }).catch(() => false)) {
  275 |     try {
  276 |       await createIncidentButton.click();
  277 |       createIncidentClicked = true;
  278 |       await page.waitForTimeout(2000);
  279 |     } catch (e) {
  280 |       console.log('Failed to click Create Incident button via role');
  281 |     }
  282 |   }
  283 |   
  284 |   // Strategy 2: Look for Create Incident as a tab
```