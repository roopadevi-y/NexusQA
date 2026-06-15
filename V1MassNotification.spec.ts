// To run this file
//npx playwright test tests/V1MassNotification.spec.ts --debug --project=chromium

import { test, expect } from '@playwright/test';

test('test', async ({ page }) => {
  await page.goto('https://demo.actilligence.com/ccc/login.htm');
  await page.getByRole('textbox', { name: 'User Name' }).click();
  await page.getByRole('textbox', { name: 'User Name' }).fill('singaporeadmin');
  await page.getByRole('link', { name: 'check Verify' }).click();
  await page.getByRole('textbox', { name: 'Password' }).click();
  await page.getByRole('textbox', { name: 'Password' }).fill('singapore@786');
  await page.getByRole('link', { name: 'input Login' }).click();
  await page.goto('https://demo.actilligence.com/ccc/main.htm#!/');
  await page.getByRole('link', { name: ' Communications ' }).click();
  await page.getByRole('link', { name: ' Mass Notification' }).click();
  await page.locator('#cdc').selectOption('ALL');
  await page.locator('#district').selectOption('ALL');
  await page.locator('#area').selectOption('ALL');
  await page.locator('#officeId').selectOption('ALL');
  await page.locator('#dept0').selectOption('200-499');
  await page.locator('#dept1').selectOption('200-512');
  await page.locator('#dept2').selectOption('200-513');
  await page.locator('#notifysms').click();
  await page.locator('#notifysms').fill('Test SMS');
  await page.locator('#notifysubject').click();
  await page.locator('#notifysubject').fill('Test Mail');
  await page.locator('#notifybody').click();
  await page.locator('#notifybody').fill('Test Email body');
  await page.getByRole('button', { name: 'Choose File' }).click();
  await page.getByRole('button', { name: 'Choose File' }).setInputFiles('D:/C-Desktop/MDMS.txt');
  page.once('dialog', dialog => {
    console.log(`Dialog message: ${dialog.message()}`);
    dialog.dismiss().catch(() => {});
  });
  await page.getByRole('button', { name: 'Send' }).click();
  await page.goto('https://demo.actilligence.com/ccc/main.htm#!/MassNotification');

  // Wait for the page to fully load (adjust selector as needed)
  await page.waitForTimeout(3000); // Wait 3 seconds for UI to settle

  // Take a final screenshot for report visibility
  await page.screenshot({ path: `V1MassNotification-final-${Date.now()}.png`, fullPage: true });

  // Close the page
  await page.close();
});

// While running the test make sure path path D:/C-Desktop/MDMS.txt