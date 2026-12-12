import { describe, expect, it } from 'vitest';
import { scopeQueryByActor } from '../../src/utils/rls.js';

describe('scopeQueryByActor RLS helper (unit)', () => {
  it('forces owner filter for regular users and prevents caller filter override', () => {
    const scoped = scopeQueryByActor(
      { _id: 'order-1', user: 'victim-id' },
      { id: 'attacker-id', role: 'user' }
    );

    expect(scoped).toEqual({
      _id: 'order-1',
      user: 'attacker-id',
    });
  });

  it('supports custom ownerField names', () => {
    const scoped = scopeQueryByActor(
      { status: 'Pending' },
      { id: 'user-42', role: 'user' },
      'customerId'
    );

    expect(scoped).toEqual({
      status: 'Pending',
      customerId: 'user-42',
    });
  });

  it('allows unscoped base filter for verified admin actors', () => {
    const scoped = scopeQueryByActor(
      { status: 'Pending' },
      { id: 'admin-1', role: 'admin' }
    );

    expect(scoped).toEqual({ status: 'Pending' });
  });

  it('throws when actor or actor.id is missing or non-primitive', () => {
    expect(() => scopeQueryByActor({}, null)).toThrow();
    expect(() => scopeQueryByActor({}, { role: 'user' })).toThrow();
    expect(() => scopeQueryByActor({}, { id: '', role: 'user' })).toThrow();
    expect(() =>
      scopeQueryByActor({}, { id: { $ne: null }, role: 'user' })
    ).toThrow();
    expect(() =>
      scopeQueryByActor({}, { id: 'user-1', role: { $ne: 'user' } })
    ).toThrow();
  });
});
