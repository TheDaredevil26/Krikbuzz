const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { signToken, requireAuth, requireRole } = require('../src/middleware/auth');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe('auth middleware', () => {
  it('requireAuth rejects missing Authorization header with 401', () => {
    const req = { headers: {} };
    const res = createMockRes();
    let called = false;

    requireAuth(req, res, () => {
      called = true;
    });

    assert.equal(called, false);
    assert.equal(res.statusCode, 401);
  });

  it('requireAuth attaches req.user for valid Bearer token', () => {
    const token = signToken({
      id: 'user-1',
      email: 'admin@krikbuzz.live',
      name: 'Match Admin',
      role: 'ADMIN',
    });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = createMockRes();
    let called = false;

    requireAuth(req, res, () => {
      called = true;
    });

    assert.equal(called, true);
    assert.equal(req.user.id, 'user-1');
    assert.equal(req.user.role, 'ADMIN');
  });

  it('requireRole enforces role and returns 403 for non-matching role', () => {
    const middleware = requireRole('ADMIN');

    const fanReq = { user: { id: 'u2', role: 'FAN' } };
    const fanRes = createMockRes();
    let fanCalled = false;
    middleware(fanReq, fanRes, () => {
      fanCalled = true;
    });
    assert.equal(fanCalled, false);
    assert.equal(fanRes.statusCode, 403);

    const adminReq = { user: { id: 'u1', role: 'ADMIN' } };
    const adminRes = createMockRes();
    let adminCalled = false;
    middleware(adminReq, adminRes, () => {
      adminCalled = true;
    });
    assert.equal(adminCalled, true);
  });
});
