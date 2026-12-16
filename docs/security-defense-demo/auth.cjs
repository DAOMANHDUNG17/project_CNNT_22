const { randomBytes, randomUUID } = require('node:crypto');
const { accounts } = require('./database.cjs');

async function attachAuth(app, jose, secrets, origin) {
  const issuer = `${origin}/auth/v1`;
  const { privateKey, publicKey } = await jose.generateKeyPair('ES256');
  const jwk = { ...await jose.exportJWK(publicKey), kid: 'e42-ephemeral', alg: 'ES256', use: 'sig' };
  const passwords = { ...secrets.passwords };
  const sessions = new Map();
  const audit = [];

  function record(event, role, detail) {
    audit.push({ event, role, ...(detail ? { detail } : {}) });
    if (audit.length > 120) audit.shift();
  }

  const user = role => {
    const { subject: id, email } = accounts[role];
    return { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
  };
  function session(req) { return sessions.get(req.headers.authorization?.slice(7)); }

  async function issue(role, res) {
    const accessToken = await new jose.SignJWT({ role: 'authenticated' })
      .setProtectedHeader({ alg: 'ES256', kid: jwk.kid }).setIssuer(issuer).setAudience('authenticated')
      .setSubject(accounts[role].subject).setJti(randomUUID()).setIssuedAt().setExpirationTime('1h').sign(privateKey);
    const refreshToken = randomBytes(32).toString('base64url');
    sessions.set(accessToken, { role, refreshToken });
    return res.json({ access_token: accessToken, refresh_token: refreshToken, token_type: 'bearer',
      expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: user(role) });
  }

  app.get('/auth/v1/.well-known/jwks.json', (_req, res) => res.json({ keys: [jwk] }));
  app.get('/qa-auth-audit', (_req, res) => res.json(audit));
  app.post('/auth/v1/token', async (req, res) => {
    let role;
    if (req.query.grant_type === 'password') {
      role = Object.keys(accounts).find(key => accounts[key].email === req.body?.email);
      const reauth = req.headers.apikey === secrets.service;
      if (!role || passwords[role] !== req.body?.password) {
        if (role && reauth) record('current_password_rejected', role);
        return res.status(400).json({ code: 'invalid_credentials', msg: 'Invalid QA credentials' });
      }
      if (reauth) record('current_password_verified', role);
    } else if (req.query.grant_type === 'refresh_token') {
      role = [...sessions.values()].find(value => value.refreshToken === req.body?.refresh_token)?.role;
    }
    if (!role) return res.status(400).json({ code: 'invalid_credentials', msg: 'Invalid QA credentials' });
    return issue(role, res);
  });
  app.get('/auth/v1/user', (req, res) => {
    const active = session(req);
    return active ? res.json(user(active.role)) : res.sendStatus(401);
  });
  app.put('/auth/v1/user', (req, res) => {
    const active = session(req);
    if (!active || req.headers.apikey !== secrets.service) return res.sendStatus(401);
    if (passwords[active.role] !== req.body?.current_password) return res.status(400).json({ code: 'validation_failed' });
    passwords[active.role] = req.body.password;
    record('self_password_updated', active.role);
    return res.json(user(active.role));
  });
  app.put('/auth/v1/admin/users/:id', (req, res) => {
    const role = Object.keys(accounts).find(key => accounts[key].subject === req.params.id);
    record('admin_reset_request_received', role ?? 'unknown');
    if (req.headers.authorization !== `Bearer ${secrets.service}` || req.headers.apikey !== secrets.service) return res.sendStatus(401);
    if (!role) return res.status(404).json({ code: 'user_not_found' });
    passwords[role] = req.body?.password;
    record('admin_password_reset', role);
    return res.json(user(role));
  });
  app.post('/auth/v1/logout', (req, res) => {
    const active = session(req);
    if (active && req.query.scope === 'global') {
      for (const [token, value] of sessions) if (value.role === active.role) sessions.delete(token);
      record('mock_global_logout', active.role);
    } else if (active) {
      sessions.delete(req.headers.authorization.slice(7));
    }
    return res.sendStatus(204);
  });
}

module.exports = { attachAuth };
