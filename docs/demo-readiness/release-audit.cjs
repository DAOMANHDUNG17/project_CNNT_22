// Local release verification only. Never included in the commit manifest.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const project = path.resolve(__dirname, '../..');
const backup = 'D:\\SmartWarehouse-Demo-Readiness-2026-11-25';
const baseline = '992845e8d72600041ff63eb819f1a7d32316e133';
const branch = 'deploy/cloud-readiness';
const message = 'feat: prepare Smart Warehouse for cloud deployment';
const mode = process.argv[2];
const assert = (condition, text) => { if (!condition) throw new Error(text); };
function git(args, encoding = 'utf8') {
  const result = spawnSync('git', args, { cwd: project, windowsHide: true, encoding, maxBuffer: 32 * 1024 * 1024 });
  if (result.status !== 0) throw new Error('Git verification failed: ' + args[0] + ' (details withheld)');
  return result.stdout;
}
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const local = name => fs.readFileSync(path.join(project, name));
const read = name => JSON.parse(fs.readFileSync(path.join(backup, name), 'utf8').replace(/^\uFEFF/, ''));
const save = (name, value) => fs.writeFileSync(path.join(backup, name), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const files = local('docs/DEMO_COMMIT_FILES.txt').toString().trim().split(/\r?\n/);
const stable = ['backend/src/auth', 'backend/src/users/users.service.ts', 'backend/src/users/users.controller.ts',
  'backend/src/users/users.dto.ts', 'backend/src/stock-movements', 'backend/src/inventory', 'backend/src/products',
  'backend/src/product-units', 'backend/src/scan-points', 'backend/src/transactions', 'backend/src/database'];
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(item => item.isDirectory()
  ? walk(path.join(dir, item.name)) : item.isFile() ? [path.join(dir, item.name)] : []);
function refs() {
  const result = git(['ls-remote', '--heads', '--tags', 'origin', 'refs/heads/main', 'refs/heads/' + branch,
    'refs/tags/v1.0.0-pre-deploy', 'refs/tags/v1.0.0-pre-deploy^{}']).trim();
  return Object.fromEntries(result ? result.split(/\r?\n/).map(line => { const [sha, ref] = line.split(/\s+/); return [ref, sha]; }) : []);
}
function preserve() {
  assert(git(['branch', '--show-current']).trim() === branch, 'Wrong branch');
  assert(git(['rev-parse', 'main']).trim() === baseline, 'main changed');
  assert(git(['rev-list', '-n', '1', 'v1.0.0-pre-deploy']).trim() === baseline, 'Tag target changed');
  git(['diff', '--exit-code', baseline, '--', ...stable]);
  const before = read('preservation-before.json');
  for (const [name, expected] of Object.entries(before)) assert(hash(local(name)).toUpperCase() === expected.toUpperCase(), 'Preserved file changed: ' + name);
  return Object.keys(before);
}
function selection() {
  assert(files.length === 45 && new Set(files).size === 45, 'Manifest must contain exactly 45 unique files');
  for (const name of files) {
    assert(!name.includes('..') && !path.isAbsolute(name) && !name.startsWith(':') && fs.statSync(path.join(project, name)).isFile(), 'Invalid manifest entry');
    assert(!/(?:security-hardening|security-qa|demo-readiness|(?:^|\/)dist\/|node_modules|\.sql$|\.(?:backup|dump|key|pem|pfx|p12|log)$)/i.test(name), 'Forbidden selected file: ' + name);
    assert(!/(?:^|\/)\.env/.test(name) || name.endsWith('/.env.example'), 'Real environment selected');
  }
  const trackedSensitive = git(['ls-files', '-z']).split('\0').filter(Boolean).filter(name =>
    /(?:^|\/)\.env(?:\.|$)/.test(name) && !/\.env(?:\.lan)?\.example$/.test(name) || /\.(?:backup|dump|pgpass|pem|key|pfx|p12)$/.test(name));
  assert(trackedSensitive.length === 0, 'Tracked credential or backup material requires review');
  const changed = git(['diff', '--name-only', 'HEAD', '-z']).split('\0').filter(Boolean);
  assert(changed.every(name => files.includes(name)), 'Tracked change outside manifest');
  const untrackedRuntime = git(['ls-files', '--others', '--exclude-standard', '-z', '--', 'backend/src', 'backend/test', 'frontend/src', 'frontend/config', 'frontend/tests']).split('\0').filter(Boolean);
  assert(untrackedRuntime.every(name => files.includes(name)), 'New runtime/test/config file missing from manifest');
  assert(local('docs/DEMO_COMMIT_MESSAGE.md').toString().trim() === message, 'Commit message differs');
  for (const name of ['docs/ACCOUNT_PASSWORD_MANAGEMENT_REPORT.md', 'docs/DEMO_SECURITY_GATE.md']) {
    const text = local(name).toString(); assert(text.includes('13/14 PASS') && text.includes('chưa xác minh thủ công'), 'Manual result missing');
  }
}
function secrets(staged = false) {
  const dotenv = require(path.join(project, 'backend/node_modules/dotenv'));
  const privateValues = new Set();
  for (const name of ['backend/.env', 'frontend/.env', 'frontend/.env.lan.local']) {
    if (!fs.existsSync(path.join(project, name))) continue;
    for (const [key, value] of Object.entries(dotenv.parse(local(name)))) {
      if (/PASSWORD|SECRET|PRIVATE|SERVICE_ROLE|DATABASE_URL/.test(key) && value.length >= 6) privateValues.add(value);
      if (/DATABASE_URL/.test(key) && value) { const u = new URL(value); if (u.password) privateValues.add(decodeURIComponent(u.password)); }
    }
  }
  const scan = (bytes, name, production = false) => {
    const text = bytes.toString('utf8');
    for (const value of privateValues) assert(!text.includes(value), 'Configured secret detected in ' + name);
    assert(!/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text), 'Private key detected in ' + name);
    assert(!/gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{30,}|sb_secret_[A-Za-z0-9_-]{20,}/.test(text), 'Credential token shape in ' + name);
    for (const jwt of text.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) || []) {
      let claims; try { claims = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()); } catch { continue; }
      assert(claims.role !== 'service_role', 'Privileged JWT in ' + name);
    }
    if (production) assert(!/warehouse-mock-session|MOCK_DISABLED|VITE_MOCK_SCENARIO/.test(text), 'Development mock in production build');
  };
  for (const name of files) scan(staged ? git(['show', ':' + name], null) : local(name), name);
  scan(git(['diff', ...(staged ? ['--cached'] : []), '--no-ext-diff']), 'diff');
  const artifacts = walk(path.join(project, 'frontend/dist'));
  for (const file of artifacts) scan(fs.readFileSync(file), 'frontend artifact', true);
  return { configuredSecretScan: 'PASS', privilegedKeyScan: 'PASS', frontendArtifactFiles: artifacts.length };
}
try {
  const preserved = preserve(); selection();
  if (mode === 'before') {
    assert(git(['rev-parse', 'HEAD']).trim() === baseline, 'Unexpected pre-commit HEAD');
    assert(!git(['diff', '--cached', '--name-only']).trim(), 'Index already contains changes');
    git(['diff', '--check']);
    const previous = read('final-gate-commit-audit.json');
    const source = previous.selectedFiles.filter(file => /^(?:backend|frontend)\//.test(file.path));
    assert(source.every(file => hash(local(file.path)) === file.sha256), 'Runtime/test/config source changed since prior verified audit; tests must be reconsidered');
    const remote = refs();
    assert(remote['refs/heads/main'] === baseline, 'Remote main differs from baseline');
    assert(!remote['refs/heads/' + branch] || remote['refs/heads/' + branch] === baseline, 'Remote deployment branch contains commits needing review');
    const evidence = { checkedAt: new Date().toISOString(), branch, head: baseline,
      main: baseline, tagObject: git(['rev-parse', 'refs/tags/v1.0.0-pre-deploy']).trim(), tagTarget: baseline,
      remoteBefore: remote, selectedFileCount: files.length, runtimeTestConfigFilesUnchanged: source.length,
      priorPassingChecksReused: true, preservedFiles: preserved, manualPasswordResult: '13/14 PASS; 1 NOT MANUALLY VERIFIED (user-reported; item identity not supplied)',
      ...secrets(), files: files.map(name => ({ path: name, sha256: hash(local(name)) })) };
    save('cloud-push-before.json', evidence);
    console.log(JSON.stringify({ gate: 'PASS_FOR_COMMIT_PUSH', files: files.length, unchangedSourceFiles: source.length, preservedFiles: preserved.length, secretScan: 'PASS', deploy: 'NOT_EXECUTED' }));
  } else if (mode === 'staged') {
    const before = read('cloud-push-before.json');
    assert(git(['rev-parse', 'HEAD']).trim() === before.head, 'HEAD changed before commit');
    assert(git(['rev-parse', 'refs/tags/v1.0.0-pre-deploy']).trim() === before.tagObject, 'Tag object changed');
    const names = git(['diff', '--cached', '--name-only', '-z']).split('\0').filter(Boolean);
    assert(JSON.stringify([...names].sort()) === JSON.stringify([...files].sort()), 'Staged file list differs from manifest');
    for (const file of before.files) {
      assert(hash(local(file.path)) === file.sha256, 'Reviewed file changed before stage: ' + file.path);
      // Git normalizes text line endings; compare index blob to Git clean-filter hash.
      assert(git(['rev-parse', ':' + file.path]).trim() === git(['hash-object', '--path=' + file.path, file.path]).trim(), 'Staged content differs from working file');
    }
    git(['diff', '--cached', '--check']);
    const scan = secrets(true);
    save('cloud-push-staged.json', { checkedAt: new Date().toISOString(), count: names.length, names, ...scan,
      stat: git(['diff', '--cached', '--stat']), mainUnchanged: true, tagUnchanged: true, noUnexpectedStagedFiles: true });
    console.log(JSON.stringify({ stagedGate: 'PASS', files: names.length, secretScan: 'PASS', businessAndRefsUnchanged: true }));
  } else if (mode === 'after') {
    const before = read('cloud-push-before.json');
    const head = git(['rev-parse', 'HEAD']).trim();
    assert(git(['log', '-1', '--format=%s']).trim() === message, 'Unexpected final commit message');
    assert(git(['rev-parse', 'HEAD^']).trim() === before.head, 'Unexpected commit parent');
    assert(!git(['diff', '--name-only', 'HEAD']).trim() && !git(['diff', '--cached', '--name-only']).trim(), 'Tracked files or index remain dirty');
    const names = git(['diff-tree', '--no-commit-id', '--name-only', '-r', '-z', 'HEAD']).split('\0').filter(Boolean);
    assert(JSON.stringify([...names].sort()) === JSON.stringify([...files].sort()), 'Committed file list differs from manifest');
    assert(git(['rev-parse', 'refs/tags/v1.0.0-pre-deploy']).trim() === before.tagObject, 'Annotated tag changed');
    const remote = refs();
    assert(remote['refs/heads/' + branch] === head, 'Remote deployment branch differs');
    assert(git(['rev-parse', 'refs/remotes/origin/' + branch]).trim() === head, 'Tracking ref differs');
    for (const ref of ['refs/heads/main', 'refs/tags/v1.0.0-pre-deploy', 'refs/tags/v1.0.0-pre-deploy^{}']) assert(remote[ref] === before.remoteBefore[ref], 'Protected remote ref changed');
    save('cloud-push-after.json', { checkedAt: new Date().toISOString(), commit: head, files: names.length, branch,
      localRemoteMatch: true, mainUnchanged: true, tagUnchanged: true, remote, trackedTreeClean: true,
      excludedUntrackedFilesPreserved: true, deploymentExecutedByAgent: false });
    console.log(JSON.stringify({ result: 'PUSH_VERIFIED', commit: head, files: names.length, localRemoteMatch: true, mainUnchanged: true, tagUnchanged: true }));
  } else throw new Error('Choose before, staged or after');
} catch (error) { console.error(error.message); process.exitCode = 1; }
