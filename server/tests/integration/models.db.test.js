import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connectDatabase, disconnectDatabase } from '../../src/config/db.js';
import { Category } from '../../src/models/Category.js';
import { Order } from '../../src/models/Order.js';
import { Product } from '../../src/models/Product.js';
import { User } from '../../src/models/User.js';
import { hashPassword, hashToken } from '../../src/utils/crypto.js';
import { scopeQueryByActor } from '../../src/utils/rls.js';

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  'mongodb://127.0.0.1:27017/smart_inventory_test_models';

describe('Phase 2 Database Models & RLS Isolation (integration)', () => {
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
  });

  it('enforces unique User email (case-insensitive) and hides sensitive fields on query and toJSON', async () => {
    const passwordHash = await hashPassword('UserSecret#2026');
    const created = await User.create({
      name: 'Alice',
      email: 'Alice@Example.com',
      passwordHash,
      emailVerificationTokenHash: hashToken('verify-secret'),
      passwordResetTokenHash: hashToken('reset-secret'),
      mfaOtpHash: hashToken('123456'),
      mfaTotpSecret: 'BASE32SECRET',
    });

    const json = created.toJSON();
    expect(json.email).toBe('alice@example.com');
    expect(json.passwordHash).toBeUndefined();
    expect(json.emailVerificationTokenHash).toBeUndefined();
    expect(json.passwordResetTokenHash).toBeUndefined();
    expect(json.mfaOtpHash).toBeUndefined();
    expect(json.mfaTotpSecret).toBeUndefined();

    const fetched = await User.findById(created._id);
    expect(fetched.passwordHash).toBeUndefined();
    expect(fetched.mfaTotpSecret).toBeUndefined();

    await expect(
      User.create({
        name: 'Duplicate',
        email: 'ALICE@example.com',
        passwordHash,
      })
    ).rejects.toThrow();
  });

  it('neutralizes Mongoose filter operator injection via sanitizeFilter', async () => {
    const passwordHash = await hashPassword('UserSecret#2026');
    await User.create({
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash,
    });

    await expect(User.findOne({ email: { $ne: '' } })).rejects.toThrow(
      /Cast to string failed/
    );
  });

  it('enforces unique Category slug and prevents cross-user Order BOLA via RLS scoping', async () => {
    const category = await Category.create({ name: 'Monitors' });
    await expect(Category.create({ name: 'Monitors' })).rejects.toThrow();

    const product = await Product.create({
      name: '4K Display',
      description: 'IPS monitor',
      price: 399.99,
      stock: 15,
      category: category._id,
    });

    const passwordHash = await hashPassword('UserSecret#2026');
    const [userA, userB] = await User.create([
      { name: 'User A', email: 'a@example.com', passwordHash },
      { name: 'User B', email: 'b@example.com', passwordHash },
    ]);

    const orderB = await Order.create({
      user: userB._id,
      items: [
        {
          product: product._id,
          name: product.name,
          quantity: 1,
          unitPrice: product.price,
        },
      ],
      totalAmount: 399.99,
      shippingAddress: {
        fullName: 'User B',
        phone: '5550199',
        street: '456 Oak Ave',
        city: 'Seattle',
        postalCode: '98101',
        country: 'US',
      },
    });

    const crossTenantQuery = scopeQueryByActor(
      { _id: orderB._id },
      { id: userA._id, role: 'user' }
    );
    const forbiddenFetch = await Order.findOne(crossTenantQuery);
    expect(forbiddenFetch).toBeNull();

    const ownerQuery = scopeQueryByActor(
      { _id: orderB._id },
      { id: userB._id, role: 'user' }
    );
    const allowedFetch = await Order.findOne(ownerQuery);
    expect(allowedFetch).not.toBeNull();
    expect(allowedFetch.totalAmount).toBe(399.99);
  });
});
