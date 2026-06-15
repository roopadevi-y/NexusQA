//To run the test use below line
// $env:ALERT_REFERENCE="3df2e9d0-5432-11f1-a80d-005056a194c6"; npx playwright test tests/V1.0GroupCall.spec.ts --debug --project=chromium

import { test, expect } from '@playwright/test';

test.use({
  headless: false,
  channel: 'chrome',
  viewport: null,
  screenshot: 'on',
  video: 'on',
});

test('test', async ({ browser }) => {
  // Create a new context with camera and microphone permissions
  const context = await browser.newContext({
    permissions: ['camera', 'microphone'],
    viewport: null,
  });
  await context.grantPermissions(['camera', 'microphone'], { origin: 'https://actilligence.com' });
  const page = await context.newPage();
  await page.goto('https://demo.actilligence.com/ccc/login.htm');
  await page.getByRole('textbox', { name: 'User Name' }).click();
  await page.getByRole('textbox', { name: 'User Name' }).fill('singaporeadmin');
  await page.getByRole('link', { name: 'check Verify' }).click();
  await page.getByRole('textbox', { name: 'Password' }).click();
  await page.getByRole('textbox', { name: 'Password' }).fill('singapore@786');
  await page.getByRole('link', { name: 'input Login' }).click();

  await page.locator('.fa.fa-navicon').first().click();
await page.waitForTimeout(5000);

// Start new recording - using dynamic alert ID
const alertId = process.env.ALERT_REFERENCE || '66c286e0-4889-11f1-97d6-005056a194c6';
await page.locator(`[id="${alertId}"]`).click();

await page.getByRole('tab', { name: 'Collaboration' }).click();


// Meeting logic: Try to join if possible, else start new meeting
const joinMeetingBtn = page.getByRole('button', { name: 'Join Meeting' });
if (await joinMeetingBtn.isVisible().catch(() => false) && await joinMeetingBtn.isEnabled().catch(() => false)) {
  // Join Meeting flow
  await joinMeetingBtn.click();
  const frame = await page.locator('iframe[name="jitsiConferenceFrame0"]').contentFrame();
  await frame.getByTestId('prejoin.joinMeeting').click();
  await frame.getByRole('button', { name: 'Leave the meeting' }).click();
  //await frame.getByRole('button', { name: 'End meeting for all' }).click();
  //await frame.getByRole('button', { name: 'OK' }).click();
  //await page.locator('.fa.fa-regular.fa-window-close').click();
  console.log('You are in call');
} else {
  // Start New Meeting flow
  await page.getByRole('button', { name: '\uf03d Group Call' }).click();
  const startNowBtn = page.getByText('Start Now');
  if (await startNowBtn.isVisible().catch(() => false) && await startNowBtn.isEnabled().catch(() => false)) {
    await startNowBtn.click();
    const frame = await page.locator('iframe[name="jitsiConferenceFrame0"]').contentFrame();
    await frame.getByTestId('prejoin.joinMeeting').click();
    await frame.getByRole('button', { name: 'Leave the meeting' }).click();
    //await frame.getByRole('button', { name: 'End meeting for all' }).click();
    //await frame.getByRole('button', { name: 'OK' }).click();
    //await page.locator('.fa.fa-regular.fa-window-close').click();
    console.log('You are in call');
  }
}


   
});