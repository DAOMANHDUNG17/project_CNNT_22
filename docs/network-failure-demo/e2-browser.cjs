const { chromium } = require('@playwright/test');
const { database, scenarios, snapshot } = require('./database.cjs');

const origin = 'http://127.0.0.1:4310';

async function installFault(page, log = event => console.log(JSON.stringify(event))) {
  let armed = true;
  await page.route(`${origin}/api/stock-movements`, async route => {
    const request = route.request();
    if (!armed || request.method() !== 'POST') return route.continue();
    const payload = request.postDataJSON();
    if (payload?.scan_code !== scenarios.E2.code || payload.movement_type !== 'IN' ||
        payload.scan_point_id !== 'QA-E-SCAN' || payload.quantity_packages !== 2) return route.continue();

    armed = false;
    try {
      const response = await route.fetch({ maxRetries: 0, maxRedirects: 0 });
      const result = await response.json();
      const proof = { status: response.status(), is_duplicate: result.is_duplicate, uuid: result.data?.transaction_id };
      if (proof.status !== 201 || proof.is_duplicate !== false || proof.uuid !== payload.transaction_id) {
        log({ event: 'E2_FAULT_NOT_INJECTED', ...proof });
        return route.fulfill({ response });
      }
      await route.abort('connectionreset');
      log({ event: 'E2_RESPONSE_DROPPED', ...proof });
    } catch {
      log({ event: 'E2_OUTCOME_UNKNOWN', uuid: payload.transaction_id });
      await route.abort('failed').catch(() => {});
    }
  });
}

async function main() {
  const status = await fetch(`${origin}/qa-control/status`, { redirect: 'error' });
  if (!status.ok || (await status.json()).database !== database) throw new Error('Start the loopback E1.2 QA gateway first.');
  const before = snapshot('E2');
  if (before.inventory?.quantity_base !== '100' || before.product_transaction_count !== 0) {
    throw new Error('E2 needs its initial stock of 100 and zero product transactions.');
  }
  const browser = await chromium.launch({ channel: 'chrome', headless: false, devtools: true });
  const closed = new Promise(resolve => browser.once('disconnected', resolve));
  try {
    const page = await browser.newPage({ viewport: null });
    await installFault(page);
    console.log('E2 ARMED — open the stock-in tab in this Chrome window. Close Chrome to finish.');
    await page.goto(`${origin}/stock-movement`);
    await closed;
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { installFault };
