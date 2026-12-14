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
  'mongodb://127.0.0.1:27017/smart_inventory_test_catalog';

const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

function createFakeImageStorage() {
  const uploaded = [];
  const deleted = [];
  let seq = 0;

  return {
    uploaded,
    deleted,
    uploadImage: async (buffer, { mime }) => {
      seq += 1;
      const publicId = `smart_inventory/prod_${seq}`;
      const url = `https://res.cloudinary.com/demo/image/upload/${publicId}.${mime === 'image/png' ? 'png' : 'jpg'}`;
      uploaded.push({ publicId, bytes: buffer.length, url });
      return { imageUrl: url, imagePublicId: publicId };
    },
    deleteImage: async (publicId) => {
      if (publicId) deleted.push(publicId);
    },
  };
}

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

describe('Phase 5 Categories, Products & Secure Image Upload (integration)', () => {
  let app;
  let storage;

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

    const envConfig = parseEnv({
      NODE_ENV: 'test',
      PORT: '5000',
      MONGODB_URI: TEST_MONGODB_URI,
      CLIENT_URL: 'http://localhost:5173',
      JWT_SECRET: 'catalog-integration-jwt-secret-32-chars!!',
      JWT_EXPIRES_IN: '1d',
      CSRF_SECRET: 'catalog-integration-csrf-secret-32-chars!',
      MFA_ENCRYPTION_KEY: 'catalog-integration-mfa-key-32-chars!!',
      RATE_LIMIT_MAX: '200',
    });

    storage = createFakeImageStorage();
    const logger = createLogger({ stream: new PassThrough(), level: 'silent' });
    const mailer = {
      sendVerificationEmail: async () => {},
      sendVerificationConfirmedEmail: async () => {},
      sendPasswordResetEmail: async () => {},
      sendPasswordChangedEmail: async () => {},
      sendMfaOtpEmail: async () => {},
      sendOrderConfirmationEmail: async () => {},
      sendOrderStatusUpdateEmail: async () => {},
    };

    app = createApp({ envConfig, logger, mailer, imageStorage: storage });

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
        name: 'Customer User',
        email: 'customer@example.com',
        passwordHash,
        role: 'user',
        isVerified: true,
        isActive: true,
      },
    ]);
  });

  it('enforces RBAC on Category CRUD and blocks deleting categories in use', async () => {
    const admin = await loginAs(app, 'admin@example.com', 'StrongPassword1');
    const customer = await loginAs(app, 'customer@example.com', 'StrongPassword1');

    // Customer cannot create categories
    await request(app)
      .post('/api/categories')
      .set('Cookie', customer.cookies)
      .set('X-CSRF-Token', customer.csrfToken)
      .send({ name: 'Peripherals' })
      .expect(403);

    // Admin creates category
    const createRes = await request(app)
      .post('/api/categories')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ name: 'Peripherals', description: 'Keyboards & mice' })
      .expect(201);
    const catId = createRes.body.category._id;
    expect(createRes.body.category.slug).toBe('peripherals');

    // Public list works
    const listRes = await request(app).get('/api/categories').expect(200);
    expect(listRes.body.categories).toHaveLength(1);

    // Admin updates category
    const patchRes = await request(app)
      .patch(`/api/categories/${catId}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ name: 'Input Devices' })
      .expect(200);
    expect(patchRes.body.category.slug).toBe('input-devices');

    // Create product referencing category -> delete must return 409
    await Product.create({
      name: 'Wireless Mouse',
      description: 'Ergonomic',
      price: 39.99,
      stock: 10,
      category: catId,
    });

    const blockedDelete = await request(app)
      .delete(`/api/categories/${catId}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .expect(409);
    expect(blockedDelete.body.error.code).toBe('CATEGORY_IN_USE');

    // Remove product -> delete succeeds
    await Product.deleteMany({});
    await request(app)
      .delete(`/api/categories/${catId}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .expect(200);
  });

  it('supports Admin Product CRUD with magic-byte validated upload and public search/filter/pagination', async () => {
    const admin = await loginAs(app, 'admin@example.com', 'StrongPassword1');
    const customer = await loginAs(app, 'customer@example.com', 'StrongPassword1');

    const catA = await Category.create({ name: 'Keyboards' });
    const catB = await Category.create({ name: 'Monitors' });

    // Rejects spoofed executable renamed to .png
    const badUpload = await request(app)
      .post('/api/products')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .field('name', 'Malicious Product')
      .field('description', 'Spoofed binary')
      .field('price', '10')
      .field('stock', '5')
      .field('category', catA._id.toString())
      .attach('image', Buffer.from('MZ\x90\x00not-a-png'), {
        filename: 'evil.png',
        contentType: 'image/png',
      });
    expect(badUpload.status).toBe(422);

    // Non-admin rejected
    await request(app)
      .post('/api/products')
      .set('Cookie', customer.cookies)
      .set('X-CSRF-Token', customer.csrfToken)
      .field('name', 'Keyboard')
      .field('description', 'Mechanical')
      .field('price', '99')
      .field('stock', '20')
      .field('category', catA._id.toString())
      .expect(403);

    // Admin creates product with genuine PNG image
    const createProd = await request(app)
      .post('/api/products')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .field('name', 'Mech Pro 75')
      .field('description', 'Hot-swappable RGB keyboard')
      .field('price', '129.99')
      .field('stock', '25')
      .field('category', catA._id.toString())
      .attach('image', VALID_PNG_BUFFER, {
        filename: 'keyboard.png',
        contentType: 'image/png',
      })
      .expect(201);

    const prodId = createProd.body.product._id;
    expect(createProd.body.product.imageUrl).toContain('https://res.cloudinary.com/');
    expect(storage.uploaded).toHaveLength(1);

    // Create second product in Monitors
    await Product.create({
      name: 'UltraWide 34',
      description: 'Curved display',
      price: 599,
      stock: 0,
      category: catB._id,
    });

    // Public search + filter + pagination
    const searchRes = await request(app)
      .get(`/api/products?search=Mech&category=${catA._id}&inStock=true&page=1&pageSize=10`)
      .expect(200);
    expect(searchRes.body.data).toHaveLength(1);
    expect(searchRes.body.data[0].name).toBe('Mech Pro 75');
    expect(searchRes.body.pagination.totalItems).toBe(1);

    // Public single product detail
    const detailRes = await request(app).get(`/api/products/${prodId}`).expect(200);
    expect(detailRes.body.product.name).toBe('Mech Pro 75');

    // Update product replaces image and deletes old Cloudinary asset
    const updateRes = await request(app)
      .patch(`/api/products/${prodId}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .field('price', '119.99')
      .attach('image', VALID_PNG_BUFFER, {
        filename: 'keyboard-v2.png',
        contentType: 'image/png',
      })
      .expect(200);
    expect(updateRes.body.product.price).toBe(119.99);
    expect(storage.deleted).toContain('smart_inventory/prod_1');

    // Delete product cleans up second image
    await request(app)
      .delete(`/api/products/${prodId}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .expect(200);
    expect(storage.deleted).toContain('smart_inventory/prod_2');
  });

  it('allows admin includeInactive via optionalAuth, hides imagePublicId, handles slug race, and guards ordered product deletion', async () => {
    const admin = await loginAs(app, 'admin@example.com', 'StrongPassword1');
    const customer = await loginAs(app, 'customer@example.com', 'StrongPassword1');

    // Concurrent category create race must resolve to 201 + 409 (never 500)
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/categories')
        .set('Cookie', admin.cookies)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ name: 'Race Category' }),
      request(app)
        .post('/api/categories')
        .set('Cookie', admin.cookies)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ name: 'Race Category' }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const cat = await Category.findOne({ slug: 'race-category' });
    const inactiveProd = await Product.create({
      name: 'Hidden Draft Item',
      description: 'Not released yet',
      price: 55,
      stock: 5,
      category: cat._id,
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/draft.png',
      imagePublicId: 'smart_inventory/secret_draft_id',
      isActive: false,
    });

    // Customer cannot see inactive product even with includeInactive=true
    const custList = await request(app)
      .get('/api/products?includeInactive=true')
      .set('Cookie', customer.cookies)
      .expect(200);
    expect(custList.body.data).toHaveLength(0);
    await request(app)
      .get(`/api/products/${inactiveProd._id}`)
      .set('Cookie', customer.cookies)
      .expect(404);

    // Admin CAN see inactive product via optionalAuth and imagePublicId is omitted
    const adminList = await request(app)
      .get('/api/products?includeInactive=true')
      .set('Cookie', admin.cookies)
      .expect(200);
    expect(adminList.body.data).toHaveLength(1);
    expect(adminList.body.data[0].imagePublicId).toBeUndefined();

    const adminDetail = await request(app)
      .get(`/api/products/${inactiveProd._id}`)
      .set('Cookie', admin.cookies)
      .expect(200);
    expect(adminDetail.body.product.imagePublicId).toBeUndefined();

    // Deleting a product referenced by an Order returns 409 PRODUCT_IN_USE
    const custUser = await User.findOne({ email: 'customer@example.com' });
    await Order.create({
      user: custUser._id,
      items: [
        {
          product: inactiveProd._id,
          name: inactiveProd.name,
          quantity: 1,
          unitPrice: inactiveProd.price,
        },
      ],
      totalAmount: 55,
      shippingAddress: {
        fullName: 'Customer',
        phone: '5550100',
        street: '1 Main St',
        city: 'NYC',
        postalCode: '10001',
        country: 'US',
      },
    });

    const delInUse = await request(app)
      .delete(`/api/products/${inactiveProd._id}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .expect(409);
    expect(delInUse.body.error.code).toBe('PRODUCT_IN_USE');
  });

  it('computes dynamic distinct buyer counts on products (excluding Cancelled orders) and ranks GET /api/products?sortBy=popular', async () => {
    const admin = await loginAs(app, 'admin@example.com', 'StrongPassword1');
    const buyerOne = await User.create({
      name: 'Buyer One',
      email: 'buyer1@example.com',
      passwordHash: await hashPassword('CustomerPass123!'),
      role: 'user',
      isVerified: true,
    });
    const buyerTwo = await User.create({
      name: 'Buyer Two',
      email: 'buyer2@example.com',
      passwordHash: await hashPassword('CustomerPass123!'),
      role: 'user',
      isVerified: true,
    });

    const catRes = await request(app)
      .post('/api/categories')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ name: 'Shipping Crates', description: 'Heavy duty boxes' })
      .expect(201);
    const catId = catRes.body.category._id;

    const createItem = async (name, price) =>
      Product.create({
        name,
        description: `${name} description`,
        price,
        stock: 25,
        category: catId,
      });

    const pZero = await createItem('Zero Sales Item', 10);
    const pOneBuyerRepeat = await createItem('Repeat Single Buyer Item', 20);
    const pTwoBuyers = await createItem('Two Buyers Item', 30);
    const pCancelledOnly = await createItem('Cancelled Only Item', 40);

    const shippingAddress = {
      fullName: 'Buyer Test',
      phone: '5550199',
      street: '99 Depot Way',
      city: 'Austin',
      postalCode: '78701',
      country: 'US',
    };

    // Buyer 1 places 2 separate non-cancelled orders for Repeat Single Buyer Item (still 1 unique buyer, 5 units)
    await Order.create({
      user: buyerOne._id,
      status: 'Delivered',
      items: [{ product: pOneBuyerRepeat._id, name: pOneBuyerRepeat.name, quantity: 2, unitPrice: 20 }],
      totalAmount: 40,
      shippingAddress,
    });
    await Order.create({
      user: buyerOne._id,
      status: 'Processing',
      items: [{ product: pOneBuyerRepeat._id, name: pOneBuyerRepeat.name, quantity: 3, unitPrice: 20 }],
      totalAmount: 60,
      shippingAddress,
    });

    // Buyer 1 & Buyer 2 both buy Two Buyers Item (2 unique buyers, 3 units)
    await Order.create({
      user: buyerOne._id,
      status: 'Pending',
      items: [{ product: pTwoBuyers._id, name: pTwoBuyers.name, quantity: 1, unitPrice: 30 }],
      totalAmount: 30,
      shippingAddress,
    });
    await Order.create({
      user: buyerTwo._id,
      status: 'Shipped',
      items: [{ product: pTwoBuyers._id, name: pTwoBuyers.name, quantity: 2, unitPrice: 30 }],
      totalAmount: 60,
      shippingAddress,
    });

    // Cancelled order must be excluded from stats
    await Order.create({
      user: buyerTwo._id,
      status: 'Cancelled',
      items: [{ product: pCancelledOnly._id, name: pCancelledOnly.name, quantity: 9, unitPrice: 40 }],
      totalAmount: 360,
      shippingAddress,
    });

    const popRes = await request(app)
      .get('/api/products?sortBy=popular&sortOrder=desc&pageSize=3')
      .expect(200);

    expect(popRes.body.data).toHaveLength(3);
    expect(popRes.body.pagination.totalItems).toBe(4);
    expect(popRes.body.data[0].name).toBe('Two Buyers Item');
    expect(popRes.body.data[0].purchaseCount).toBe(2);
    expect(popRes.body.data[0].unitsSold).toBe(3);

    expect(popRes.body.data[1].name).toBe('Repeat Single Buyer Item');
    expect(popRes.body.data[1].purchaseCount).toBe(1);
    expect(popRes.body.data[1].unitsSold).toBe(5);

    const detailRes = await request(app).get(`/api/products/${pTwoBuyers._id}`).expect(200);
    expect(detailRes.body.product.purchaseCount).toBe(2);
    expect(detailRes.body.product.unitsSold).toBe(3);

    const cancelledDetail = await request(app).get(`/api/products/${pCancelledOnly._id}`).expect(200);
    expect(cancelledDetail.body.product.purchaseCount).toBe(0);
    expect(cancelledDetail.body.product.unitsSold).toBe(0);

    const zeroDetail = await request(app).get(`/api/products/${pZero._id}`).expect(200);
    expect(zeroDetail.body.product.purchaseCount).toBe(0);

    // Public catalog endpoints enable edge caching; authenticated/admin requests never cache publicly
    const publicCats = await request(app).get('/api/categories').expect(200);
    expect(publicCats.headers['cache-control']).toContain('public');
    expect(publicCats.headers['cache-control']).toContain('s-maxage=30');
    expect(popRes.headers['cache-control']).toContain('public');

    const adminCats = await request(app)
      .get('/api/categories')
      .set('Cookie', admin.cookies)
      .expect(200);
    expect(adminCats.headers['cache-control']).toBe('private, no-store');

    const adminProds = await request(app)
      .get('/api/products?includeInactive=true')
      .set('Cookie', admin.cookies)
      .expect(200);
    expect(adminProds.headers['cache-control']).toBe('private, no-store');
  });

  it('stores validated PNG product image inline when Cloudinary storage is unconfigured and blocks oversized inline files', async () => {
    const envNoCloud = parseEnv({
      NODE_ENV: 'test',
      PORT: '5000',
      MONGODB_URI: TEST_MONGODB_URI,
      CLIENT_URL: 'http://localhost:5173',
      JWT_SECRET: 'catalog-integration-jwt-secret-32-chars!!',
      JWT_EXPIRES_IN: '1d',
      CSRF_SECRET: 'catalog-integration-csrf-secret-32-chars!',
      MFA_ENCRYPTION_KEY: 'catalog-integration-mfa-key-32-chars!!',
      RATE_LIMIT_MAX: '200',
    });
    const logger = createLogger({ stream: new PassThrough(), level: 'silent' });
    const appNoCloud = createApp({
      envConfig: envNoCloud,
      logger,
      mailer: {
        sendVerificationEmail: async () => {},
        sendVerificationConfirmedEmail: async () => {},
        sendPasswordResetEmail: async () => {},
        sendPasswordChangedEmail: async () => {},
        sendMfaOtpEmail: async () => {},
        sendOrderConfirmationEmail: async () => {},
        sendOrderStatusUpdateEmail: async () => {},
      },
    });

    const cat = await Category.create({ name: 'Cold Storage' });
    const admin = await loginAs(appNoCloud, 'admin@example.com', 'StrongPassword1');

    const created = await request(appNoCloud)
      .post('/api/products')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .field('name', 'Thermal Crate')
      .field('description', 'Insulated shipping bin without Cloudinary credentials.')
      .field('price', '79.5')
      .field('stock', '14')
      .field('category', cat._id.toString())
      .attach('image', VALID_PNG_BUFFER, 'thermal.png')
      .expect(201);

    expect(created.body.product.imageUrl).toMatch(/^data:image\/png;base64,/);

    // Oversized > 750 KB PNG when Cloudinary is unconfigured fails clearly with 422
    const bigPngHeader = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489',
      'hex'
    );
    const oversizedPng = Buffer.concat([bigPngHeader, Buffer.alloc(760 * 1024, 0x41)]);
    const bigRes = await request(appNoCloud)
      .post('/api/products')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrfToken)
      .field('name', 'Too Big Crate')
      .field('description', 'Exceeds inline storage cap.')
      .field('price', '20')
      .field('stock', '5')
      .field('category', cat._id.toString())
      .attach('image', oversizedPng, 'huge.png')
      .expect(422);

    expect(bigRes.body.error.code).toBe('IMAGE_TOO_LARGE');
  });
});
