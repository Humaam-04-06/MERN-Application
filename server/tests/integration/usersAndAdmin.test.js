import { PassThrough } from 'node:stream';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { connectDatabase, disconnectDatabase } from '../../src/config/db.js';
import { parseEnv } from '../../src/config/env.js';
import { createLogger } from '../../src/config/logger.js';
import { Category } from '../../src/models/Category.js';
import { Order } from '../../src/models/Order.js';
import { Product } from '../../src/models/Product.js';
import { User } from '../../src/models/User.js';
import { hashPassword } from '../../src/utils/crypto.js';

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  'mongodb://127.0.0.1:27017/smart_inventory_test_admin';

function mergeCookies(existing = [], incoming = []) {
  const map = new Map();
  for (const c of [...existing, ...incoming]) {
    const [pair] = c.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) map.set(pair.slice(0, eq).trim(), pair.trim());
  }
  return Array.from(map.values());
}

async function loginAs(app, email, password) {
  const csrfRes = await request(app).get('/api/csrf-token').expect(200);
  const csrfToken = csrfRes.body.csrfToken;
  let cookies = csrfRes.headers['set-cookie'];

  const loginRes = await request(app)
    .post('/api/auth/login')
    .set('Cookie', cookies)
    .set('X-CSRF-Token', csrfToken)
    .send({ email, password })
    .expect(200);

  cookies = mergeCookies(cookies, loginRes.headers['set-cookie']);
  return { csrfToken, cookies, user: loginRes.body.user };
}

describe('Phase 7 User Profile, Admin User Management & Dashboard (integration)', () => {
  let app;
  let sentEmails;

  beforeAll(async () => {
    await connectDatabase(TEST_MONGODB_URI);
  }, 15_000);

  afterAll(async () => {
    await disconnectDatabase();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Category.deleteMany({}),
      Product.deleteMany({}),
      Order.deleteMany({}),
    ]);

    sentEmails = [];
    const mailer = {
      sendVerificationEmail: async () => {},
      sendVerificationConfirmedEmail: async () => {},
      sendPasswordResetEmail: async () => {},
      sendPasswordChangedEmail: async (payload) => {
        sentEmails.push({ type: 'password_changed', ...payload });
      },
      sendMfaOtpEmail: async () => {},
      sendOrderConfirmationEmail: async () => {},
      sendOrderStatusUpdateEmail: async () => {},
    };

    const envConfig = parseEnv({
      NODE_ENV: 'test',
      PORT: '5000',
      MONGODB_URI: TEST_MONGODB_URI,
      CLIENT_URL: 'http://localhost:5173',
      JWT_SECRET: 'admin-integration-jwt-secret-32-chars!!',
      JWT_EXPIRES_IN: '1d',
      CSRF_SECRET: 'admin-integration-csrf-secret-32-chars!',
      MFA_ENCRYPTION_KEY: 'admin-integration-mfa-key-32-chars!!',
      RATE_LIMIT_MAX: '200',
    });

    const logger = createLogger({ stream: new PassThrough(), level: 'silent' });
    app = createApp({ envConfig, logger, mailer });

    const passwordHash = await hashPassword('StrongPassword1');
    await User.create([
      {
        name: 'Admin User',
        email: 'admin@example.com',
        passwordHash,
        role: 'admin',
        isVerified: true,
        isActive: true,
      },
      {
        name: 'Alice Customer',
        email: 'alice@example.com',
        phone: '555-0100',
        passwordHash,
        role: 'user',
        isVerified: true,
        isActive: true,
      },
      {
        name: 'Bob Customer',
        email: 'bob@example.com',
        passwordHash,
        role: 'user',
        isVerified: true,
        isActive: true,
      },
    ]);
  });

  it('allows user to view/update profile, change password with session rotation, and toggle email MFA', async () => {
    const alice = await loginAs(app, 'alice@example.com', 'StrongPassword1');
    const oldCookies = [...alice.cookies];

    // View profile
    const profileRes = await request(app)
      .get('/api/users/profile')
      .set('Cookie', alice.cookies)
      .expect(200);
    expect(profileRes.body.user.email).toBe('alice@example.com');

    // Reject mass assignment on profile update
    await request(app)
      .patch('/api/users/profile')
      .set('Cookie', alice.cookies)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ name: 'Alice', role: 'admin' })
      .expect(422);

    // Valid profile update
    const updatedProfile = await request(app)
      .patch('/api/users/profile')
      .set('Cookie', alice.cookies)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ name: 'Alice Verified', phone: '+1 555 222 3344' })
      .expect(200);
    expect(updatedProfile.body.user.name).toBe('Alice Verified');
    expect(updatedProfile.body.user.phone).toBe('+1 555 222 3344');

    // Wrong current password rejected
    await request(app)
      .patch('/api/users/password')
      .set('Cookie', alice.cookies)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({
        currentPassword: 'WrongPassword1',
        newPassword: 'NewStrongPassword2',
      })
      .expect(401);

    // Valid password change rotates cookie, invalidates old cookie, sends email #4
    const pwRes = await request(app)
      .patch('/api/users/password')
      .set('Cookie', alice.cookies)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({
        currentPassword: 'StrongPassword1',
        newPassword: 'NewStrongPassword2',
      })
      .expect(200);
    expect(sentEmails.some((e) => e.type === 'password_changed')).toBe(true);

    const rotatedCookies = mergeCookies(alice.cookies, pwRes.headers['set-cookie']);
    await request(app).get('/api/users/profile').set('Cookie', oldCookies).expect(401);
    await request(app).get('/api/users/profile').set('Cookie', rotatedCookies).expect(200);

    // Changing MFA without valid currentPassword must fail
    await request(app)
      .patch('/api/users/mfa')
      .set('Cookie', rotatedCookies)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ mfaEnabled: true, mfaMethod: 'email' })
      .expect(422);

    await request(app)
      .patch('/api/users/mfa')
      .set('Cookie', rotatedCookies)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({
        mfaEnabled: true,
        mfaMethod: 'email',
        currentPassword: 'WrongPassword1',
      })
      .expect(401);

    // Enable email MFA with valid currentPassword (and rotates tokenVersion)
    const mfaRes = await request(app)
      .patch('/api/users/mfa')
      .set('Cookie', rotatedCookies)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({
        mfaEnabled: true,
        mfaMethod: 'email',
        currentPassword: 'NewStrongPassword2',
      })
      .expect(200);
    expect(mfaRes.body.user.mfaEnabled).toBe(true);
    expect(mfaRes.body.user.mfaMethod).toBe('email');
    await request(app).get('/api/users/profile').set('Cookie', rotatedCookies).expect(401);
  });

  it('supports Admin User Management (list, details, activate/deactivate, delete, self-guard) and blocks non-admins', async () => {
    const admin = await loginAs(app, 'admin@example.com', 'StrongPassword1');
    const alice = await loginAs(app, 'alice@example.com', 'StrongPassword1');
    const bobUser = await User.findOne({ email: 'bob@example.com' });

    // Customer blocked from admin endpoints
    await request(app).get('/api/admin/users').set('Cookie', alice.cookies).expect(403);
    await request(app).get('/api/admin/dashboard').set('Cookie', alice.cookies).expect(403);

    // Admin lists and searches users without sensitive fields
    const listRes = await request(app)
      .get('/api/admin/users?search=alice')
      .set('Cookie', admin.cookies)
      .expect(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].passwordHash).toBeUndefined();

    // Admin views individual user details
    const detailRes = await request(app)
      .get(`/api/admin/users/${bobUser._id}`)
      .set('Cookie', admin.cookies)
      .expect(200);
    expect(detailRes.body.user.email).toBe('bob@example.com');
    expect(detailRes.body.orderSummary).toEqual({ totalOrders: 0, totalSpent: 0 });

    // Admin cannot deactivate or delete self
    await request(app)
      .patch(`/api/admin/users/${admin.user._id}/status`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ isActive: false })
      .expect(409);

    await request(app)
      .delete(`/api/admin/users/${admin.user._id}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .expect(409);

    // Deactivate Alice -> Alice's session immediately rejected
    await request(app)
      .patch(`/api/admin/users/${alice.user._id}/status`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ isActive: false })
      .expect(200);

    await request(app).get('/api/users/profile').set('Cookie', alice.cookies).expect(403);

    // Delete Bob
    await request(app)
      .delete(`/api/admin/users/${bobUser._id}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .expect(200);
    expect(await User.findById(bobUser._id)).toBeNull();
  });

  it('computes accurate Admin Dashboard counts and sales statistics', async () => {
    const admin = await loginAs(app, 'admin@example.com', 'StrongPassword1');
    const aliceUser = await User.findOne({ email: 'alice@example.com' });
    const cat = await Category.create({ name: 'Laptops' });
    const prod = await Product.create({
      name: 'DevBook 14',
      description: 'Workstation',
      price: 1000,
      stock: 20,
      category: cat._id,
    });

    const shipping = {
      fullName: 'Alice',
      phone: '5550100',
      street: '1 Main',
      city: 'Austin',
      postalCode: '78701',
      country: 'US',
    };

    await Order.create([
      {
        user: aliceUser._id,
        items: [{ product: prod._id, name: prod.name, quantity: 1, unitPrice: 1000 }],
        totalAmount: 1000,
        status: 'Pending',
        shippingAddress: shipping,
      },
      {
        user: aliceUser._id,
        items: [{ product: prod._id, name: prod.name, quantity: 2, unitPrice: 1000 }],
        totalAmount: 2000,
        status: 'Delivered',
        shippingAddress: shipping,
      },
      {
        user: aliceUser._id,
        items: [{ product: prod._id, name: prod.name, quantity: 1, unitPrice: 1000 }],
        totalAmount: 1000,
        status: 'Cancelled',
        shippingAddress: shipping,
      },
    ]);

    const dash = await request(app)
      .get('/api/admin/dashboard')
      .set('Cookie', admin.cookies)
      .expect(200);

    expect(dash.body.totalUsers).toBe(3);
    expect(dash.body.activeUsers).toBe(3);
    expect(dash.body.verifiedUsers).toBe(3);
    expect(dash.body.totalProducts).toBe(1);
    expect(dash.body.totalOrders).toBe(3);
    expect(dash.body.pendingOrders).toBe(1);
    expect(dash.body.completedOrders).toBe(1);
    expect(dash.body.cancelledOrders).toBe(1);
    expect(dash.body.salesStats.grossRevenue).toBe(3000);
    expect(dash.body.salesStats.deliveredRevenue).toBe(2000);

    // Deleting a user who has order history is blocked with 409 USER_HAS_ORDERS
    const delWithOrders = await request(app)
      .delete(`/api/admin/users/${aliceUser._id}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .expect(409);
    expect(delWithOrders.body.error.code).toBe('USER_HAS_ORDERS');
  });

  it('supports OAuth provider avatar choice, custom magic-byte avatar upload, and avatar removal without leaking avatarPublicId', async () => {
    const validPng = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );
    const oauthUser = await User.create({
      name: 'Nadia OAuth',
      email: 'nadia-oauth@example.com',
      passwordHash: await hashPassword('StrongPassword1'),
      role: 'user',
      authProvider: 'github',
      githubId: 'gh-9901',
      oauthAvatarUrl: 'https://avatars.githubusercontent.com/u/9901?v=4',
      avatarSource: 'none',
      isVerified: true,
      isActive: true,
    });

    const session = await loginAs(app, 'nadia-oauth@example.com', 'StrongPassword1');
    expect(session.user.needsAvatarChoice).toBe(true);

    // 1) Pick GitHub provider avatar
    const chooseProviderRes = await request(app)
      .patch('/api/users/avatar/choice')
      .set('Cookie', session.cookies)
      .set('X-CSRF-Token', session.csrfToken)
      .send({ choice: 'provider' })
      .expect(200);

    expect(chooseProviderRes.body.user.avatarUrl).toBe(
      'https://avatars.githubusercontent.com/u/9901?v=4'
    );
    expect(chooseProviderRes.body.user.needsAvatarChoice).toBe(false);
    expect(chooseProviderRes.body.user.avatarSource).toBe('github');

    // 2) Reject fake-extension non-image file
    await request(app)
      .post('/api/users/avatar')
      .set('Cookie', session.cookies)
      .set('X-CSRF-Token', session.csrfToken)
      .attach('avatar', Buffer.from('<svg onload=alert(1)></svg>'), {
        filename: 'evil.png',
        contentType: 'image/png',
      })
      .expect(422);

    // 3) Upload valid PNG avatar
    const uploadRes = await request(app)
      .post('/api/users/avatar')
      .set('Cookie', session.cookies)
      .set('X-CSRF-Token', session.csrfToken)
      .attach('avatar', validPng, { filename: 'avatar.png', contentType: 'image/png' })
      .expect(200);

    expect(uploadRes.body.user.avatarSource).toBe('upload');
    expect(uploadRes.body.user.avatarUrl).toMatch(/^(https:\/\/|data:image\/png;base64,)/);
    expect(uploadRes.body.user.avatarPublicId).toBeUndefined();

    // 4) Delete avatar cleanly
    const delRes = await request(app)
      .delete('/api/users/avatar')
      .set('Cookie', session.cookies)
      .set('X-CSRF-Token', session.csrfToken)
      .expect(200);

    expect(delRes.body.user.avatarUrl).toBe('');
    expect(delRes.body.user.needsAvatarChoice).toBe(false);
    expect(oauthUser._id).toBeTruthy();
  });
});
