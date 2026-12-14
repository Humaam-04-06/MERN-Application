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
  'mongodb://127.0.0.1:27017/smart_inventory_test_orders';

const SHIPPING_ADDRESS = {
  fullName: 'Alice Shopper',
  phone: '555-0101',
  street: '100 Market St',
  city: 'Austin',
  postalCode: '78701',
  country: 'US',
};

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
  return { csrfToken, cookies };
}

describe('Phase 6 Orders, Atomic Stock Control & Admin Lifecycle (integration)', () => {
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
      sendPasswordChangedEmail: async () => {},
      sendMfaOtpEmail: async () => {},
      sendOrderConfirmationEmail: async (payload) => {
        sentEmails.push({ type: 'order_confirmation', ...payload });
      },
      sendOrderStatusUpdateEmail: async (payload) => {
        sentEmails.push({ type: 'order_status_update', ...payload });
      },
    };

    const envConfig = parseEnv({
      NODE_ENV: 'test',
      PORT: '5000',
      MONGODB_URI: TEST_MONGODB_URI,
      CLIENT_URL: 'http://localhost:5173',
      JWT_SECRET: 'orders-integration-jwt-secret-32-chars!!',
      JWT_EXPIRES_IN: '1d',
      CSRF_SECRET: 'orders-integration-csrf-secret-32-chars!',
      MFA_ENCRYPTION_KEY: 'orders-integration-mfa-key-32-chars!!',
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
        name: 'User One',
        email: 'user1@example.com',
        passwordHash,
        role: 'user',
        isVerified: true,
        isActive: true,
      },
      {
        name: 'User Two',
        email: 'user2@example.com',
        passwordHash,
        role: 'user',
        isVerified: true,
        isActive: true,
      },
    ]);
  });

  it('places order atomically, decrements stock, sends confirmation email, and enforces BOLA/IDOR isolation', async () => {
    const user1 = await loginAs(app, 'user1@example.com', 'StrongPassword1');
    const user2 = await loginAs(app, 'user2@example.com', 'StrongPassword1');
    const cat = await Category.create({ name: 'Hardware' });
    const prodA = await Product.create({
      name: 'SSD 1TB',
      description: 'NVMe SSD',
      price: 89.5,
      stock: 5,
      category: cat._id,
    });

    // Rejects client-tampered fields (totalAmount, unitPrice, status)
    await request(app)
      .post('/api/orders')
      .set('Cookie', user1.cookies)
      .set('X-CSRF-Token', user1.csrfToken)
      .send({
        items: [{ productId: prodA._id.toString(), quantity: 2 }],
        totalAmount: 1,
        shippingAddress: SHIPPING_ADDRESS,
      })
      .expect(422);

    // Valid order placement
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Cookie', user1.cookies)
      .set('X-CSRF-Token', user1.csrfToken)
      .send({
        items: [{ productId: prodA._id.toString(), quantity: 2 }],
        shippingAddress: SHIPPING_ADDRESS,
      })
      .expect(201);

    const orderId = orderRes.body.order._id;
    expect(orderRes.body.order.totalAmount).toBe(179);
    expect(orderRes.body.order.status).toBe('Pending');
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].type).toBe('order_confirmation');
    expect(sentEmails[0].to).toBe('user1@example.com');

    const updatedProd = await Product.findById(prodA._id);
    expect(updatedProd.stock).toBe(3);

    // User 1 sees order in /my and /:id
    const myRes = await request(app)
      .get('/api/orders/my')
      .set('Cookie', user1.cookies)
      .expect(200);
    expect(myRes.body.data).toHaveLength(1);

    await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Cookie', user1.cookies)
      .expect(200);

    // User 2 cannot access User 1's order (BOLA/IDOR) or admin list
    await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Cookie', user2.cookies)
      .expect(404);
    await request(app)
      .get('/api/orders')
      .set('Cookie', user2.cookies)
      .expect(403);
  });

  it('rolls back decremented stock on partial multi-item failure and prevents concurrent overselling', async () => {
    const user1 = await loginAs(app, 'user1@example.com', 'StrongPassword1');
    const user2 = await loginAs(app, 'user2@example.com', 'StrongPassword1');
    const cat = await Category.create({ name: 'Peripherals' });

    const prod1 = await Product.create({
      name: 'Webcam',
      description: '1080p',
      price: 40,
      stock: 5,
      category: cat._id,
    });
    const prod2 = await Product.create({
      name: 'Limited Mic',
      description: 'USB mic',
      price: 60,
      stock: 1,
      category: cat._id,
    });

    // Multi-item order where item 2 lacks stock -> item 1 stock MUST be rolled back to 5
    const partialFail = await request(app)
      .post('/api/orders')
      .set('Cookie', user1.cookies)
      .set('X-CSRF-Token', user1.csrfToken)
      .send({
        items: [
          { productId: prod1._id.toString(), quantity: 2 },
          { productId: prod2._id.toString(), quantity: 3 },
        ],
        shippingAddress: SHIPPING_ADDRESS,
      });
    expect(partialFail.status).toBe(409);
    expect(partialFail.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect((await Product.findById(prod1._id)).stock).toBe(5);
    expect((await Product.findById(prod2._id)).stock).toBe(1);

    // Concurrent oversell race: prod3 has stock=3, two simultaneous requests ask for qty=2
    const prod3 = await Product.create({
      name: 'Hot GPU Stand',
      description: 'Aluminum bracket',
      price: 25,
      stock: 3,
      category: cat._id,
    });

    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/orders')
        .set('Cookie', user1.cookies)
        .set('X-CSRF-Token', user1.csrfToken)
        .send({
          items: [{ productId: prod3._id.toString(), quantity: 2 }],
          shippingAddress: SHIPPING_ADDRESS,
        }),
      request(app)
        .post('/api/orders')
        .set('Cookie', user2.cookies)
        .set('X-CSRF-Token', user2.csrfToken)
        .send({
          items: [{ productId: prod3._id.toString(), quantity: 2 }],
          shippingAddress: SHIPPING_ADDRESS,
        }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
    expect((await Product.findById(prod3._id)).stock).toBe(1);
  });

  it('supports Admin order lifecycle, restores stock on Cancelled, and sends status update emails', async () => {
    const admin = await loginAs(app, 'admin@example.com', 'StrongPassword1');
    const user1 = await loginAs(app, 'user1@example.com', 'StrongPassword1');
    const cat = await Category.create({ name: 'Cables' });
    const prod = await Product.create({
      name: 'USB-C Hub',
      description: '7-in-1',
      price: 35,
      stock: 10,
      category: cat._id,
    });

    const createRes = await request(app)
      .post('/api/orders')
      .set('Cookie', user1.cookies)
      .set('X-CSRF-Token', user1.csrfToken)
      .send({
        items: [{ productId: prod._id.toString(), quantity: 4 }],
        shippingAddress: SHIPPING_ADDRESS,
      })
      .expect(201);
    const orderId = createRes.body.order._id;
    expect((await Product.findById(prod._id)).stock).toBe(6);

    // Admin views all orders with customer details
    const adminList = await request(app)
      .get('/api/orders?status=Pending')
      .set('Cookie', admin.cookies)
      .expect(200);
    expect(adminList.body.data).toHaveLength(1);
    expect(adminList.body.data[0].user.email).toBe('user1@example.com');

    // Non-admin blocked from status update
    await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Cookie', user1.cookies)
      .set('X-CSRF-Token', user1.csrfToken)
      .send({ status: 'Processing' })
      .expect(403);

    // Admin moves Pending -> Processing -> Cancelled
    await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ status: 'Processing', note: 'Packing items' })
      .expect(200);

    const cancelRes = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ status: 'Cancelled', note: 'Customer requested cancel' })
      .expect(200);

    expect(cancelRes.body.order.status).toBe('Cancelled');
    expect(cancelRes.body.order.statusHistory).toHaveLength(3);
    // Stock restored back to 10
    expect((await Product.findById(prod._id)).stock).toBe(10);

    // Terminal state: cannot transition Cancelled -> Delivered (never restores/changes twice)
    await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ status: 'Delivered' })
      .expect(409);

    const statusEmails = sentEmails.filter((e) => e.type === 'order_status_update');
    expect(statusEmails).toHaveLength(2);
    expect(statusEmails[1].status).toBe('Cancelled');
  });

  it('honors Idempotency-Key retries, blocks split-line qty cap bypass, validates phone, and hides admin changedBy from customers', async () => {
    const admin = await loginAs(app, 'admin@example.com', 'StrongPassword1');
    const user1 = await loginAs(app, 'user1@example.com', 'StrongPassword1');
    const cat = await Category.create({ name: 'Accessories' });
    const prod = await Product.create({
      name: 'HDMI Cable',
      description: '2m 4K cable',
      price: 15,
      stock: 50,
      category: cat._id,
    });

    // Rejects invalid phone format
    await request(app)
      .post('/api/orders')
      .set('Cookie', user1.cookies)
      .set('X-CSRF-Token', user1.csrfToken)
      .send({
        items: [{ productId: prod._id.toString(), quantity: 1 }],
        shippingAddress: { ...SHIPPING_ADDRESS, phone: 'not-a-phone!!@#' },
      })
      .expect(422);

    // Rejects split-line quantity sum > 1000
    await request(app)
      .post('/api/orders')
      .set('Cookie', user1.cookies)
      .set('X-CSRF-Token', user1.csrfToken)
      .send({
        items: [
          { productId: prod._id.toString(), quantity: 600 },
          { productId: prod._id.toString(), quantity: 500 },
        ],
        shippingAddress: SHIPPING_ADDRESS,
      })
      .expect(422);

    // Idempotency-Key prevents duplicate orders on retry and blocks different payload reuse
    const idemKey = 'checkout-intent-123456';
    const first = await request(app)
      .post('/api/orders')
      .set('Cookie', user1.cookies)
      .set('X-CSRF-Token', user1.csrfToken)
      .set('Idempotency-Key', idemKey)
      .send({
        items: [{ productId: prod._id.toString(), quantity: 2 }],
        shippingAddress: SHIPPING_ADDRESS,
      })
      .expect(201);

    const retrySame = await request(app)
      .post('/api/orders')
      .set('Cookie', user1.cookies)
      .set('X-CSRF-Token', user1.csrfToken)
      .set('Idempotency-Key', idemKey)
      .send({
        items: [{ productId: prod._id.toString(), quantity: 2 }],
        shippingAddress: SHIPPING_ADDRESS,
      })
      .expect(200);
    expect(retrySame.body.order._id).toBe(first.body.order._id);
    expect((await Product.findById(prod._id)).stock).toBe(48);

    await request(app)
      .post('/api/orders')
      .set('Cookie', user1.cookies)
      .set('X-CSRF-Token', user1.csrfToken)
      .set('Idempotency-Key', idemKey)
      .send({
        items: [{ productId: prod._id.toString(), quantity: 5 }],
        shippingAddress: SHIPPING_ADDRESS,
      })
      .expect(422);

    // Admin updates order -> customer view hides statusHistory.changedBy & supports admin search by orderNumber
    const orderId = first.body.order._id;
    const orderNum = first.body.order.orderNumber;
    await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ status: 'Processing', note: 'In queue' })
      .expect(200);

    const custDetail = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Cookie', user1.cookies)
      .expect(200);
    expect(custDetail.body.order.statusHistory[0].changedBy).toBeUndefined();

    const searchOrders = await request(app)
      .get(`/api/orders?search=${orderNum}`)
      .set('Cookie', admin.cookies)
      .expect(200);
    expect(searchOrders.body.data).toHaveLength(1);
    expect(searchOrders.body.data[0]._id).toBe(orderId);

    // Owner and admin can download STOW PDF invoice; cross-user BOLA returns 404
    const user2 = await loginAs(app, 'user2@example.com', 'StrongPassword1');
    await request(app)
      .get(`/api/orders/${orderId}/invoice`)
      .set('Cookie', user2.cookies)
      .expect(404);

    const ownerPdf = await request(app)
      .get(`/api/orders/${orderId}/invoice`)
      .set('Cookie', user1.cookies)
      .expect(200);
    expect(ownerPdf.headers['content-type']).toContain('application/pdf');
    expect(ownerPdf.headers['content-disposition']).toContain(
      `attachment; filename="stow-invoice-${orderNum}.pdf"`
    );
    expect(ownerPdf.headers['cache-control']).toBe('no-store');
    expect(ownerPdf.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    const invoiceRateLimit = ownerPdf.headers['ratelimit-policy'] || '';
    const policyLimitMatch = /^(\d+);/.exec(invoiceRateLimit);
    expect(policyLimitMatch).not.toBeNull();
    expect(Number(policyLimitMatch[1])).toBeLessThanOrEqual(30);

    const adminPdf = await request(app)
      .get(`/api/orders/${orderId}/invoice`)
      .set('Cookie', admin.cookies)
      .expect(200);
    expect(adminPdf.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });
});
