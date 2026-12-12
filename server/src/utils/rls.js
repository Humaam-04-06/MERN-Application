import mongoose from 'mongoose';

const VALID_ROLES = new Set(['user', 'admin']);

function isValidActorId(id) {
  if (typeof id === 'string') {
    return id.trim().length > 0;
  }
  return id instanceof mongoose.Types.ObjectId;
}

/**
 * Enforces row-level ownership scoping on MongoDB query filters for non-admin actors.
 */
export function scopeQueryByActor(baseFilter = {}, actor, ownerField = 'user') {
  if (!actor || !isValidActorId(actor.id) || !VALID_ROLES.has(actor.role)) {
    throw new Error('Valid authenticated actor (id and role) is required for RLS scoping');
  }

  if (actor.role === 'admin') {
    return { ...baseFilter };
  }

  return {
    ...baseFilter,
    [ownerField]: actor.id,
  };
}
