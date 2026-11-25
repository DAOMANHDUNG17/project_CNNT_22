// Local evidence helper only. Excluded from every commit in D4.1.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const project = path.resolve(__dirname, '../..');
const stateFile = path.join(__dirname, 'd41-state.json');
const state = JSON.parse(fs.readFileSync(stateFile));
const mode = process.argv[2];
const files = ['README.md', 'package.json', 'package-lock.json', 'frontend/package.json', 'frontend/package-lock.json',
  'frontend/tests/unit/production-config.test.ts', 'frontend/tests/unit/multi-host.test.ts', 'frontend/tests/unit/lan-vite.test.ts',
  'docs/VERCEL_PRODUCTION_BUILD_FIX_REPORT.md'];
const message = 'fix: resolve Vercel production TypeScript build errors';
function git(args, input) {
  const result = cp.spawnSync('git', args, { cwd: project, encoding: 'utf8', input, windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  assert.equal(result.status, 0, 'Git operation failed: ' + args[0]); return result.stdout;
}
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const read = name => fs.readFileSync(path.join(project, name));
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(item => item.isDirectory()
  ? walk(path.join(dir, item.name)) : item.isFile() ? [path.join(dir, item.name)] : []);
try {
  assert.equal(git(['branch', '--show-current']).trim(), 'deploy/cloud-readiness');
  assert.equal(git(['rev-parse', 'main']).trim(), state.protectedRefs.main);
  assert.equal(git(['rev-parse', 'refs/tags/v1.0.0-pre-deploy']).trim(), state.protectedRefs.tag);
  for (const [name, expected] of Object.entries(state.privateFiles)) assert.equal(sha(read(name)), expected, 'Private file changed: ' + name);
  git(['diff', '--exit-code', state.commit, '--', 'backend', 'frontend/src', 'frontend/config', 'frontend/vite.config.ts', 'frontend/tsconfig.json', 'vercel.json']);
  for (const name of ['package.json', 'frontend/package.json']) {
    const original = JSON.parse(git(['show', state.commit + ':' + name]));
    const current = JSON.parse(read(name)); original.engines.node = '24.x'; assert.deepEqual(current, original, 'Unexpected package/dependency change');
  }
  for (const name of ['package-lock.json', 'frontend/package-lock.json']) {
    const original = JSON.parse(git(['show', state.commit + ':' + name])); const current = JSON.parse(read(name));
    for (const key of name === 'package-lock.json' ? ['', 'frontend'] : ['']) original.packages[key].engines.node = '24.x';
    assert.deepEqual(current, original, 'Unexpected lockfile/dependency change');
  }
  assert(!/:\s*any\b|\bas\s+any\b|@ts-ignore|@ts-nocheck/.test(read('frontend/tests/unit/production-config.test.ts').toString()), 'Typechecking bypass detected');
  assert(!fs.existsSync(path.join(state.candidate, 'frontend/.env')), 'Unexpected env in candidate');
  assert(!fs.readdirSync(path.join(state.candidate, 'frontend')).some(name => name.startsWith('.env.test-')), 'Test probe not cleaned');
  const dotenv = require(path.join(project, 'backend/node_modules/dotenv'));
  const secrets = new Set();
  for (const name of Object.keys(state.privateFiles)) for (const [key, value] of Object.entries(dotenv.parse(read(name)))) {
    if (/SECRET|PASSWORD|PRIVATE|SERVICE_ROLE|DATABASE_URL/.test(key) && value.length >= 6) secrets.add(value);
    if (/DATABASE_URL/.test(key) && value) { const url = new URL(value); if (url.password) secrets.add(decodeURIComponent(url.password)); }
  }
  function scan(bytes, name, artifact = false) {
    const text = bytes.toString();
    for (const secret of secrets) assert(!text.includes(secret), 'Known secret in ' + name);
    assert(!/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{30,}|sb_secret_[A-Za-z0-9_-]{20,}/.test(text), 'Credential shape in ' + name);
    for (const jwt of text.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) || []) {
      let claims; try { claims = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()); } catch { continue; }
      assert(claims.role !== 'service_role' && !(claims.sub && claims.exp && claims.role !== 'anon'), 'Private JWT in ' + name);
    }
    if (artifact) assert(!/warehouse-mock-session|MOCK_DISABLED|VITE_MOCK_SCENARIO/.test(text), 'Development mock in production artifact');
  }
  const artifacts = walk(path.join(state.candidate, 'frontend/dist'));
  assert(fs.statSync(path.join(state.candidate, 'frontend/dist/index.html')).size > 0);
  for (const file of artifacts) scan(fs.readFileSync(file), 'isolated frontend artifact', true);
  for (const name of files) {
    assert(!/\.env|\.sql$|\.backup$|demo-readiness|security-qa/.test(name), 'Forbidden file');
    if (mode === 'before') {
      const target = path.join(state.candidate, name); fs.mkdirSync(path.dirname(target), { recursive: true });
      if (name.startsWith('docs/')) fs.copyFileSync(path.join(project, name), target);
    }
    assert(read(name).equals(fs.readFileSync(path.join(state.candidate, name))), 'Verified candidate differs: ' + name);
    scan(mode === 'staged' ? Buffer.from(git(['show', ':' + name])) : read(name), name);
  }
  const staged = git(['diff', '--cached', '--name-only', '-z']).split('\0').filter(Boolean);
  git(['diff', '--check']); git(['diff', '--cached', '--check']);
  scan(Buffer.from(git(['diff', '--no-ext-diff', ...(mode === 'staged' ? ['--cached'] : [])])), 'Git diff');
  if (mode === 'before') {
    assert.equal(git(['rev-parse', 'HEAD']).trim(), state.commit);
    assert.equal(staged.length, 0, 'Existing staged work must be preserved');
    const changed = git(['diff', '--name-only', '-z']).split('\0').filter(Boolean);
    assert(changed.every(name => files.includes(name)), 'Unexpected changed file');
    state.fixFiles = files; state.commitMessage = message;
    state.validatedHashes = Object.fromEntries(files.map(name => [name, sha(read(name))]));
    state.secretScan = 'PASS'; state.artifactsScanned = artifacts.length;
    fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
  } else if (mode === 'staged') {
    assert.deepEqual([...staged].sort(), [...files].sort(), 'Wrong staged selection');
    for (const name of files) {
      assert.equal(sha(read(name)), state.validatedHashes[name]);
      assert.equal(git(['rev-parse', ':' + name]).trim(), git(['hash-object', '--path=' + name, '--stdin'], read(name)).trim(), 'Staged content mismatch');
    }
    fs.writeFileSync(path.join(state.base, 'staged-audit.json'), JSON.stringify({ checkedAt: new Date().toISOString(), files, secretScan: 'PASS', candidateMatchesIndex: true, protectedSourceUnchanged: true }, null, 2), { flag: 'wx' });
  } else throw new Error('Use before or staged');
  console.log(JSON.stringify({ mode, gate: 'PASS', files: files.length, artifactsScanned: artifacts.length, secretScan: 'PASS', backendAndBusinessSourceUnchanged: true, mainAndTagUnchanged: true }));
} catch (error) { console.error(error.message); process.exitCode = 1; }
