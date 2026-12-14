import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { Category } from '../../src/models/Category.js';
import { Order } from '../../src/models/Order.js';
import { Product } from '../../src/models/Product.js';
import { User } from '../../src/models/User.js';

async function getValidationErrors(doc) {
  try {
    await doc.validate();
    return null;
  } catch (err) {
    return err.errors;
  }
}

describe('Mongoose schema validation rules (unit)', () => {
  it('rejects invalid User email and unsupported role', async () => {
    const badUser = new User({
      name: 'Alice',
      email: 'not-an-email',
      passwordHash: '$2a$12$abcdefghijklmnopqrstuv',
      role: 'superadmin',
    });

    const errors = await getValidationErrors(badUser);
    expect(errors.email).toBeDefined();
    expect(errors.role).toBeDefined();
  });

  it('normalizes Category slug from name when omitted and requires name', async () => {
    const cat = new Category({ name: 'Office Electronics & Gear' });
    const errors = await getValidationErrors(cat);
    expect(errors).toBeNull();
    expect(cat.slug).toBe('office-electronics-gear');

    const empty = new Category({});
    const emptyErrors = await getValidationErrors(empty);
    expect(emptyErrors.name).toBeDefined();
  });

  it('rejects negative Product price, negative stock, and fractional stock', async () => {
    const badProduct = new Product({
      name: 'Mechanical Keyboard',
      description: 'Tactile switches',
      price: -10,
      stock: -1,
      category: new mongoose.Types.ObjectId(),
    });
    const errors = await getValidationErrors(badProduct);
    expect(errors.price).toBeDefined();
    expect(errors.stock).toBeDefined();

    const fractionalStock = new Product({
      name: 'Mouse',
      description: 'Wireless mouse',
      price: 25,
      stock: 1.5,
      category: new mongoose.Types.ObjectId(),
    });
    const fracErrors = await getValidationErrors(fractionalStock);
    expect(fracErrors.stock).toBeDefined();
  });

  it('rejects empty Order items, invalid status enum, and zero/negative quantities', async () => {
    const badOrder = new Order({
      user: new mongoose.Types.ObjectId(),
      items: [],
      totalAmount: 0,
      status: 'Refunded',
      shippingAddress: {
        fullName: 'Alice',
        phone: '1234567890',
        street: '123 Main St',
        city: 'Austin',
        postalCode: '78701',
        country: 'US',
      },
    });
    const errors = await getValidationErrors(badOrder);
    expect(errors.items).toBeDefined();
    expect(errors.status).toBeDefined();

    const badQtyOrder = new Order({
      user: new mongoose.Types.ObjectId(),
      items: [
        {
          product: new mongoose.Types.ObjectId(),
          name: 'Mouse',
          quantity: 0,
          unitPrice: 25,
        },
      ],
      totalAmount: 0,
      shippingAddress: {
        fullName: 'Alice',
        phone: '1234567890',
        street: '123 Main St',
        city: 'Austin',
        postalCode: '78701',
        country: 'US',
      },
    });
    const qtyErrors = await getValidationErrors(badQtyOrder);
    expect(qtyErrors['items.0.quantity']).toBeDefined();
  });

  it('rejects symbol-only Category names that produce empty slugs', async () => {
    const badCat = new Category({ name: '!!!' });
    const errors = await getValidationErrors(badCat);
    expect(errors.slug).toBeDefined();
  });

  it('rejects unsafe or SSRF-prone Product imageUrl values and accepts https URLs', async () => {
    const xssProduct = new Product({
      name: 'Desk Lamp',
      description: 'LED lamp',
      price: 49.99,
      stock: 10,
      category: new mongoose.Types.ObjectId(),
      imageUrl: 'javascript:alert(1)',
    });
    expect((await getValidationErrors(xssProduct)).imageUrl).toBeDefined();

    const ssrfProduct = new Product({
      name: 'Desk Lamp',
      description: 'LED lamp',
      price: 49.99,
      stock: 10,
      category: new mongoose.Types.ObjectId(),
      imageUrl: 'http://169.254.169.254/latest/meta-data/',
    });
    expect((await getValidationErrors(ssrfProduct)).imageUrl).toBeDefined();

    const safeProduct = new Product({
      name: 'Desk Lamp',
      description: 'LED lamp',
      price: 49.99,
      stock: 10,
      category: new mongoose.Types.ObjectId(),
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/lamp.jpg',
    });
    expect(await getValidationErrors(safeProduct)).toBeNull();

    const safeLocalProduct = new Product({
      name: 'Olive Tote',
      description: 'Storage bin',
      price: 34,
      stock: 10,
      category: new mongoose.Types.ObjectId(),
      imageUrl: '/catalog/olive-tote.jpg',
    });
    expect(await getValidationErrors(safeLocalProduct)).toBeNull();

    for (const badPath of [
      '/catalog/../../secret.jpg',
      '//catalog/olive-tote.jpg',
      '/catalog/olive-tote.jpg?x=1',
      'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
    ]) {
      const badLocal = new Product({
        name: 'Bad Path',
        description: 'Invalid path',
        price: 10,
        stock: 1,
        category: new mongoose.Types.ObjectId(),
        imageUrl: badPath,
      });
      expect((await getValidationErrors(badLocal)).imageUrl).toBeDefined();
    }

    const safeInlinePng = new Product({
      name: 'Inline Crate',
      description: 'Valid inline PNG preview',
      price: 25,
      stock: 4,
      category: new mongoose.Types.ObjectId(),
      imageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    });
    expect(await getValidationErrors(safeInlinePng)).toBeNull();
  });

  it('rejects Order when totalAmount does not match items sum and supports statusHistory.changedBy', async () => {
    const actorId = new mongoose.Types.ObjectId();
    const tamperedOrder = new Order({
      user: actorId,
      items: [
        {
          product: new mongoose.Types.ObjectId(),
          name: 'Keyboard',
          quantity: 2,
          unitPrice: 50,
        },
      ],
      totalAmount: 1,
      statusHistory: [{ status: 'Pending', changedBy: actorId, note: 'Placed' }],
      shippingAddress: {
        fullName: 'Alice',
        phone: '1234567890',
        street: '123 Main St',
        city: 'Austin',
        postalCode: '78701',
        country: 'US',
      },
    });
    const errors = await getValidationErrors(tamperedOrder);
    expect(errors.totalAmount).toBeDefined();
    expect(tamperedOrder.statusHistory[0].changedBy).toEqual(actorId);
  });
});
