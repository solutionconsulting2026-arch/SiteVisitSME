import fs from 'node:fs';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = 'screenshots';

test.describe('SME Site Visit Mobile E2E', () => {
  test('token -> OTP -> fill sample data -> annotate photo -> sign -> submit -> success + screenshots & sample PDF', async ({
    page,
  }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    fs.mkdirSync('docs', { recursive: true });

    // 1. Open token link at 360px to verify zero horizontal overflow
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/sv#t=demo-nusantara');
    await expect(page.getByRole('heading', { name: /staff verification/i })).toBeVisible({
      timeout: 15000,
    });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);

    // 2. Verify Staff ID & OTP (123456)
    await page.getByLabel(/6-digit otp/i).fill('123456');
    await page.getByRole('button', { name: /unlock site visit/i }).click();

    await expect(page.getByText('Nusantara Organic Foods Sdn Bhd')).toBeVisible({
      timeout: 10000,
    });

    // Capture Home screenshots (390px & 1440px)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/home-390.png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/home-1440.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });

    // 3. Use Demo Panel -> Fill sample data
    await page.getByRole('button', { name: /open site visit demo panel/i }).click();
    await page.getByRole('button', { name: /fill sample data/i }).click();
    await expect(page.getByText('86% complete')).toBeVisible({ timeout: 15000 });

    // Capture Location screenshots (390px & 1440px)
    await page.goto('/sv/locations');
    await expect(page.getByRole('heading', { name: 'Location 1' })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/location-390.png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/location-1440.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });

    // 4. Open Photos & Annotation Editor
    await page.goto('/sv/photos');
    await expect(
      page.getByRole('heading', { name: 'Premises exterior & signage' })
    ).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/photo-grid-390.png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/photo-grid-1440.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });

    // Tap first photo to open AnnotationEditor
    await page.locator('button img[alt="Site visit capture"]').first().click();
    await expect(page.getByRole('dialog', { name: /photo annotation editor/i })).toBeVisible();

    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    if (box) {
      // Drop 3 pins
      await page.mouse.click(box.x + 80, box.y + 80);
      await page.mouse.click(box.x + 150, box.y + 110);
      await page.mouse.click(box.x + 210, box.y + 140);
      // Fill notes for 3 pins
      await page.getByLabel('Comment for pin 1').fill('Front signage verified');
      await page.getByLabel('Comment for pin 2').fill('Loading bay clear');
      await page.getByLabel('Comment for pin 3').fill('Security gate intact');
      // Add arrow then undo once
      await page.getByRole('button', { name: 'Arrow' }).click();
      await page.mouse.move(box.x + 60, box.y + 60);
      await page.mouse.down();
      await page.mouse.move(box.x + 120, box.y + 120);
      await page.mouse.up();
      await page.getByRole('button', { name: 'Undo' }).click();
    }

    await page.screenshot({ path: `${SCREENSHOT_DIR}/annotation-390.png` });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/annotation-1440.png` });
    await page.setViewportSize({ width: 390, height: 844 });

    await page.getByRole('button', { name: /save copy/i }).click();
    await expect(page.getByText('3 pin(s)').first()).toBeVisible({ timeout: 8000 });

    // 5. Capture FLQ with Red result screenshot (temporarily flip item 1 to NO, screenshot, then restore YES)
    await page.goto('/sv/flq');
    await page
      .getByRole('radiogroup', { name: 'FLQ item 1', exact: true })
      .getByRole('radio', { name: 'No' })
      .click();
    await expect(page.getByText('FLQ Result: RED')).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/flq-red-390.png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/flq-red-1440.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByRole('radiogroup', { name: 'FLQ item 1', exact: true })
      .getByRole('radio', { name: 'Yes' })
      .click();

    // 6. Review, Sign & Generate Sample PDF
    await page.goto('/sv/review');
    await page.screenshot({ path: `${SCREENSHOT_DIR}/review-390.png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/review-1440.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });

    // Draw RM signature
    const sigCanvas = page.getByLabel(/rm signature/i);
    await sigCanvas.scrollIntoViewIfNeeded();
    const sigBox = await sigCanvas.boundingBox();
    if (sigBox) {
      await page.mouse.move(sigBox.x + 40, sigBox.y + 40);
      await page.mouse.down();
      await page.mouse.move(sigBox.x + 180, sigBox.y + 80, { steps: 5 });
      await page.mouse.up();
    }
    await expect(page.getByText('Signature captured')).toBeVisible();

    // Generate PDF preview & save sample-report.pdf
    await page.getByRole('button', { name: /generate report preview/i }).click();
    await expect(page.getByRole('dialog', { name: /site visit report/i })).toBeVisible({
      timeout: 20000,
    });
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('link', { name: /download pdf/i }).click();
    const download = await downloadPromise;
    await download.saveAs('docs/sample-report.pdf');
    await page.getByRole('button', { name: 'Close' }).last().click();

    // 7. Submit to CRM -> Success screen
    await page.getByRole('button', { name: /submit to crm/i }).first().click();
    await expect(page.getByRole('heading', { name: /site visit submitted/i })).toBeVisible({
      timeout: 25000,
    });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/success-390.png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/success-1440.png`, fullPage: true });
  });
});
