const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const https = require('node:https');
const { createInterface } = require('node:readline/promises');
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';
const { chromium, expect } = require('@playwright/test');
const qa = require('../security-qa/local-qa.cjs');
const { accounts, database, controlUuid, deniedUuid, runtimeRoot, verify, snapshot, resetMovement } = require('./database.cjs');
const { api, allowed, other, loadSecrets } = require('./server.cjs');

const roles = ['ADMIN','STAFF','VIEWER'];
const newPassword = () => `E42!${randomBytes(18).toString('base64url')}`;
const staffGrantPath = `/api/users/${accounts.STAFF.id}/scan-points`;
const staffResetPath = `/api/users/${accounts.STAFF.id}/password`;
const approvedOrigins = new Set([api, allowed, other]);
const headed = process.argv.includes('--record');
const evidence = [];
const input = headed ? createInterface({ input: process.stdin, output: process.stdout }) : null;

function emit(caseId, step, details = {}) {
  const item = { at: new Date().toISOString(), caseId, step, ...details };
  evidence.push(item);
  console.log(JSON.stringify(item));
}

async function pause(label, page) {
  if (!input) return;
  if (page) await page.bringToFront();
  await input.question(`${label}  [Enter] `);
}

function localHttps(path, body) {
  return new Promise((resolve, reject) => {
    const request = https.request(new URL(path, allowed), {
      ca: qa.fs.readFileSync(qa.path.join(qa.root, 'qa-server.crt')),
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json', apikey: 'local-public-e42' } : undefined,
      timeout: 5000,
    }, response => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { text += chunk; });
      response.on('end', () => {
        try { resolve({ status: response.statusCode, data: JSON.parse(text) }); }
        catch { reject(new Error('Invalid local QA response.')); }
      });
    });
    request.on('timeout', () => request.destroy(new Error('Local QA timeout.')));
    request.on('error', reject);
    request.end(body ? JSON.stringify(body) : undefined);
  });
}

async function pageFor(browser) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block' });
  await context.route('**/*', route => approvedOrigins.has(new URL(route.request().url()).origin) ? route.continue() : route.abort('blockedbyclient'));
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  return page;
}

async function login(page, role, password, route) {
  await page.goto(`${allowed}${route}`);
  await page.locator('input[type=email]').fill(accounts[role].email);
  await page.locator('input[type=password]').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(`${allowed}${route}`);
}

async function browserApi(page, pathname, method = 'GET', body) {
  return page.evaluate(async ({ api, pathname, method, body }) => {
    const key = Object.keys(localStorage).find(name => /^sb-.*-auth-token$/.test(name));
    const { access_token: token } = JSON.parse(localStorage.getItem(key) ?? '{}');
    if (!token) throw new Error('QA browser session missing');
    const response = await fetch(api + pathname, { method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    const data = await response.json();
    return { status: response.status, message: data.message, role: data.role, count: data.count,
      points: Array.isArray(data.data) ? data.data.map(point => point.scan_point_id) : undefined,
      changed: data.changed, requires_relogin: data.requires_relogin };
  }, { api, pathname, method, body });
}

async function tc01(browser, passwords) {
  const id = 'E4-TC01';
  const before = verify();
  emit(id, 'baseline', { stock: before.inventory.quantity_base, rows: before.transactions.length, grant: before.assignment });
  assert.equal(before.inventory.quantity_base, '100');
  assert.equal(before.transactions.length, 0);
  assert.equal(before.assignment.active, true);
  const staff = await pageFor(browser);
  const admin = await pageFor(browser);
  await login(staff, 'STAFF', passwords.STAFF, '/stock-movement');
  await login(admin, 'ADMIN', passwords.ADMIN, '/users');
  const sessions = { signIns: 0 };
  staff.on('request', req => { if (req.url().startsWith(`${allowed}/auth/v1/token`)) sessions.signIns++; });
  const movement = transaction_id => ({ transaction_id, scan_code: 'QA-E4-BOX12', scan_point_id: 'QA-E4-A', movement_type: 'IN', quantity_packages: 1 });
  await staff.locator('#stock-scan-code').fill('QA-E4-BOX12');
  await expect(staff.getByRole('button', { name: 'Xác nhận nhập kho' })).toBeEnabled();
  await pause('STAFF có quyền ban đầu. Quay form rồi nhấn Enter để ghi lượt đối chứng.', staff);
  const initial = await browserApi(staff, '/api/scan-points/my');
  const isMovement = req => req.url() === `${api}/api/stock-movements` && req.method() === 'POST';
  const [controlRequest, control] = await Promise.all([staff.waitForRequest(isMovement),
    browserApi(staff, '/api/stock-movements', 'POST', movement(controlUuid))]);
  const afterControl = snapshot();
  emit(id, 'staff_control', { myStatus: initial.status, points: initial.points, writeStatus: control.status,
    message: control.message, stock: afterControl.inventory.quantity_base, transactions: afterControl.transactions });
  assert.deepEqual(initial.points, ['QA-E4-A']);
  assert.equal(control.status, 201);
  assert.equal(afterControl.inventory.quantity_base, '112');
  assert.equal(afterControl.transactions.length, 1);

  const staffRow = admin.getByRole('row').filter({ hasText: accounts.STAFF.username });
  await staffRow.getByRole('button', { name: 'Sửa người dùng', exact: true }).click();
  const dialog = admin.getByRole('dialog');
  await expect(dialog.getByRole('radio', { name: /QA-E4-A/ })).toBeChecked();
  await pause('ADMIN đang mở phân công STAFF. Nhấn Enter để bỏ điểm quét và lưu.', admin);
  let revoked = false;
  const restore = async () => {
    const restored = await browserApi(admin, staffGrantPath, 'PUT', { scan_point_ids: ['QA-E4-A'] });
    const access = await browserApi(staff, '/api/scan-points/my');
    emit(id, 'grant_restored', { adminStatus: restored.status, staffStatus: access.status, points: access.points, state: snapshot().assignment });
    assert.equal(restored.status, 200);
    assert.deepEqual(access.points, ['QA-E4-A']);
    revoked = false;
  };
  try {
    await dialog.getByRole('radio', { name: 'Chưa phân công', exact: true }).check();
    const [revoke] = await Promise.all([admin.waitForResponse(res => res.url() === `${api}${staffGrantPath}` && res.request().method() === 'PUT'),
      dialog.getByRole('button', { name: 'Lưu người dùng' }).click()]);
    revoked = revoke.ok();
    const afterRevoke = snapshot();
    const my = await browserApi(staff, '/api/scan-points/my');
    emit(id, 'admin_revoked', { status: revoke.status(), staffStatus: my.status, points: my.points, grant: afterRevoke.assignment });
    assert.equal(revoke.status(), 200);
    assert.equal(afterRevoke.assignment.active, false);
    assert.deepEqual(my.points, []);
    await pause('Quyền đã thu hồi. Nhấn Enter để gửi một lượt mới từ cùng phiên STAFF.', staff);
    const [deniedRequest, denied] = await Promise.all([staff.waitForRequest(isMovement),
      browserApi(staff, '/api/stock-movements', 'POST', movement(deniedUuid))]);
    const controlAuthorization = await controlRequest.headerValue('authorization');
    const sameSession = typeof controlAuthorization === 'string' && controlAuthorization === await deniedRequest.headerValue('authorization');
    const afterDeny = snapshot();
    await staff.getByRole('button', { name: 'Làm mới' }).click();
    await expect(staff.getByRole('button', { name: 'Xác nhận nhập kho' })).toBeDisabled();
    emit(id, 'staff_denied', { status: denied.status, message: denied.message, stock: afterDeny.inventory.quantity_base,
      transactions: afterDeny.transactions, deniedUuidCount: afterDeny.transactions.filter(row => row.transaction_id === deniedUuid).length,
      uiDisabled: true, newLoginRequests: sessions.signIns, sameSession });
    assert.equal(denied.status, 403);
    assert.deepEqual(afterDeny.inventory, afterControl.inventory);
    assert.deepEqual(afterDeny.transactions, afterControl.transactions);
    assert.equal(sessions.signIns, 0);
    assert.equal(sameSession, true);
    await pause('Quay 403 và kết quả đối chiếu. Nhấn Enter để ADMIN cấp lại quyền.', staff);
    await restore();
    const reset = resetMovement();
    emit(id, 'fixture_ready', { stock: reset.inventory.quantity_base, rows: reset.transactions.length, grant: reset.assignment });
  } finally {
    if (revoked || snapshot().assignment.active === false) await restore();
  }
}

async function changeInUi(page, current, next, onSubmitted) {
  await page.getByLabel('Mật khẩu hiện tại', { exact: true }).fill(current);
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill(next);
  await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill(next);
  const [response] = await Promise.all([page.waitForResponse(res => res.url() === `${api}/api/account/password` && res.request().method() === 'PATCH'),
    page.getByRole('button', { name: 'Cập nhật mật khẩu' }).click()]);
  onSubmitted?.(response.status());
  const body = await response.json();
  return { status: response.status(), changed: body.changed, requires_relogin: body.requires_relogin,
    refresh_sessions_revoked: body.refresh_sessions_revoked, message: body.message };
}

async function tc02(browser, passwords) {
  const id = 'E4-TC02';
  const dbBefore = snapshot();
  const startAudit = (await localHttps('/qa-auth-audit')).data.length;
  let admin;
  for (const role of roles) {
    emit(id, 'role_begin', { role });
    const page = await pageFor(browser);
    await login(page, role, passwords[role], '/settings');
    await expect(page.getByText('Thay đổi mật khẩu', { exact: true })).toBeVisible();
    emit(id, 'settings_loaded', { role });
    await pause(`${role} đang ở Cài đặt tài khoản. Nhấn Enter để kiểm mật khẩu hiện tại sai.`, page);
    const next = newPassword();
    const wrong = await changeInUi(page, newPassword(), next, status => emit(id, 'wrong_current_http', { role, status }));
    const rejectedAudit = (await localHttps('/qa-auth-audit')).data.at(-1);
    assert.equal(wrong.status, 400);
    assert.deepEqual(rejectedAudit, { event: 'current_password_rejected', role });
    await expect(page.getByText(/Mật khẩu hiện tại không đúng/)).toBeVisible();
    emit(id, 'wrong_current', { role, ...wrong, providerEvent: rejectedAudit.event });
    await pause('Quay lỗi 400. Nhấn Enter để đổi bằng mật khẩu hiện tại hợp lệ.', page);
    const changed = await changeInUi(page, passwords[role], next);
    await page.waitForURL(url => url.pathname === '/login');
    emit(id, 'self_change', { role, ...changed, redirectedToLogin: true });
    assert.equal(changed.status, 200);
    assert.equal(changed.changed, true);
    assert.equal(changed.requires_relogin, true);
    passwords[role] = next;
    await pause(`${role} đã đổi mật khẩu và được chuyển về trang đăng nhập.`, page);
    await login(page, role, next, role === 'ADMIN' ? '/users' : '/settings');
    if (role === 'ADMIN') { admin = page; continue; }
    await page.goto(`${allowed}/users`);
    await expect(page.getByText('Bạn chưa có quyền truy cập', { exact: true })).toBeVisible();
    assert.equal(await page.getByRole('button', { name: 'Đặt lại mật khẩu' }).count(), 0);
    const auditBefore = (await localHttps('/qa-auth-audit')).data.length;
    const candidate = newPassword();
    const denied = await browserApi(page, `/api/users/${accounts.ADMIN.id}/password`, 'PATCH', { new_password: candidate, confirm_password: candidate });
    assert.equal(denied.status, 403);
    assert.equal((await localHttps('/qa-auth-audit')).data.length, auditBefore);
    emit(id, 'admin_reset_denied', { role, ...denied, uiForbidden: true, resetButtonCount: 0, providerReached: false });
    await pause(`${role} nhận 403 trên giao diện và API. Quay rồi nhấn Enter.`, page);
  }
  const staff = admin.getByRole('row').filter({ hasText: accounts.STAFF.username });
  await staff.getByRole('button', { name: 'Đặt lại mật khẩu', exact: true }).click();
  const modal = admin.getByRole('dialog');
  await expect(modal.getByText(/Bạn đang thay đổi thông tin đăng nhập/)).toBeVisible();
  emit(id, 'admin_reset_dialog', { targetRole: 'STAFF' });
  await pause('ADMIN đang mở hộp thoại đặt lại cho STAFF. Nhấn Enter để xác nhận.', admin);
  const replacement = newPassword();
  await modal.getByLabel('Mật khẩu mới', { exact: true }).fill(replacement);
  await modal.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill(replacement);
  let adminResetRequests = 0;
  admin.on('request', request => { if (request.url() === `${api}${staffResetPath}` && request.method() === 'PATCH') adminResetRequests++; });
  const submit = modal.locator('button[type=submit]');
  await submit.click();
  await expect(modal.getByText('Vui lòng xác nhận thao tác đặt lại mật khẩu.', { exact: true })).toBeVisible();
  assert.equal(adminResetRequests, 0);
  emit(id, 'admin_acknowledgement_required', { targetRole: 'STAFF', requests: adminResetRequests });
  await pause('Quay yêu cầu xác nhận. Nhấn Enter để xác nhận và gửi một PATCH.', admin);
  await modal.getByRole('checkbox', { name: /Tôi xác nhận đặt lại mật khẩu/ }).check();
  const [reset] = await Promise.all([admin.waitForResponse(res => res.url() === `${api}${staffResetPath}` && res.request().method() === 'PATCH'),
    submit.click()]);
  const body = await reset.json();
  await expect(modal).toBeHidden();
  assert.equal(reset.status(), 200);
  assert.equal(adminResetRequests, 1);
  assert.equal(body.changed, true);
  assert.equal(body.refresh_sessions_revoked, false);
  const adminSession = await browserApi(admin, '/api/auth/me');
  assert.equal(adminSession.status, 200);
  const oldLogin = await localHttps('/auth/v1/token?grant_type=password', { email: accounts.STAFF.email, password: passwords.STAFF });
  const newLogin = await localHttps('/auth/v1/token?grant_type=password', { email: accounts.STAFF.email, password: replacement });
  assert.equal(oldLogin.status, 400);
  assert.equal(newLogin.status, 200);
  passwords.STAFF = replacement;
  const audit = (await localHttps('/qa-auth-audit')).data.slice(startAudit);
  assert.deepEqual(audit.filter(event => event.event === 'self_password_updated').map(event => event.role), roles);
  assert.deepEqual(audit.filter(event => event.event === 'admin_password_reset').map(event => event.role), ['STAFF']);
  assert.deepEqual(snapshot(), dbBefore);
  emit(id, 'admin_reset_succeeded', { status: reset.status(), changed: body.changed, targetRole: 'STAFF',
    refreshSessionsRevoked: body.refresh_sessions_revoked, adminSessionStatus: adminSession.status,
    oldMockLoginStatus: oldLogin.status, newMockLoginStatus: newLogin.status, businessDbUnchanged: true, providerAudit: audit });
  await pause('Quay kết quả đặt lại và audit đã lọc. Nhấn Enter để tiếp tục.', admin);
}

function corsHeaders(response) {
  return Object.fromEntries(['access-control-allow-origin','access-control-allow-methods','access-control-allow-headers','vary']
    .map(name => [name, response.headers.get(name)]));
}

async function tc03(browser, passwords) {
  const id = 'E4-TC03';
  const endpoint = `${api}/api/auth/me`;
  const signed = await localHttps('/auth/v1/token?grant_type=password', { email: accounts.VIEWER.email, password: passwords.VIEWER });
  assert.equal(signed.status, 200);
  const token = signed.data.access_token;
  for (const [origin, permitted] of [[allowed,true],[other,false]]) {
    const preflight = await fetch(endpoint, { method: 'OPTIONS', redirect: 'error', headers: {
      Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization',
    } });
    emit(id, 'preflight', { origin, status: preflight.status, headers: corsHeaders(preflight) });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), permitted ? origin : null);
    if (permitted) assert.match(preflight.headers.get('access-control-allow-headers') ?? '', /authorization/i);
    const page = await pageFor(browser);
    await page.goto(`${origin}/qa-cors`);
    const result = await page.evaluate(async ({ endpoint, token }) => {
      const outcome = document.querySelector('#outcome');
      try {
        const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } });
        const body = await response.json();
        outcome.textContent = `Trình duyệt đọc được HTTP ${response.status}. Vai trò ${body.role}.`;
        return { readable: true, status: response.status, role: body.role };
      } catch (error) {
        outcome.textContent = `Trình duyệt từ chối việc đọc phản hồi (${error.name}).`;
        return { readable: false, error: error.name };
      }
    }, { endpoint, token });
    emit(id, 'browser', { origin, ...result });
    assert.equal(result.readable, permitted);
    if (permitted) { assert.equal(result.status, 200); assert.equal(result.role, 'VIEWER'); }
    await pause('Quay kết quả origin này rồi nhấn Enter.', page);
  }
  const unauth = await fetch(endpoint, { headers: { Origin: allowed }, redirect: 'error' });
  const forbidden = await fetch(`${api}/api/auth/admin-check`, { headers: { Origin: allowed, Authorization: `Bearer ${token}` }, redirect: 'error' });
  const node = await fetch(endpoint, { headers: { Origin: other, Authorization: `Bearer ${token}` }, redirect: 'error' });
  emit(id, 'auth_controls', { allowedWithoutToken: unauth.status, viewerAdminRoute: forbidden.status,
    nodeWithOtherOrigin: node.status, nodeHeaders: corsHeaders(node) });
  assert.equal(unauth.status, 401);
  assert.equal(forbidden.status, 403);
  assert.equal(node.status, 200);
  assert.equal(node.headers.get('access-control-allow-origin'), null);
}

async function main() {
  const tag = process.argv.find(arg => /^TC0[123]$/.test(arg));
  const tasks = { TC01: tc01, TC02: tc02, TC03: tc03 };
  const target = await localHttps('/qa-status');
  assert.equal(target.data?.database, database);
  verify();
  const passwords = { ...loadSecrets().passwords };
  const results = {};
  for (const [code, task] of Object.entries(tasks)) {
    if (tag && tag !== code) continue;
    const browser = await chromium.launch({ channel: 'chrome', headless: !headed });
    try {
      await task(browser, passwords);
      results[code] = 'PASS';
    } catch (error) {
      results[code] = 'FAIL';
      const reason = error.name === 'AssertionError' ? 'AssertionError' : error.name === 'TimeoutError' ? 'TimeoutError' : 'VerificationError';
      const operation = /^(locator\.\w+|page\.\w+)/.exec(error.message)?.[1];
      emit(`E4-${code}`, 'failure', { reason, operation, lastCompletedStep: evidence.filter(event => event.caseId === `E4-${code}`).at(-1)?.step });
    } finally {
      await browser.close();
    }
  }
  const file = `verification-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  qa.fs.writeFileSync(qa.path.join(runtimeRoot, file), JSON.stringify({ results, evidence }, null, 2), { flag: 'wx' });
  console.log(JSON.stringify({ results, evidenceFile: file }));
  if (Object.values(results).includes('FAIL')) process.exitCode = 1;
}

main().catch(() => { console.error('E4.2 verification could not start. Check loopback services and database identity.'); process.exitCode = 1; })
  .finally(() => input?.close());
