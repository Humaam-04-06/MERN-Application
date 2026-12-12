import 'dotenv/config';
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { parseEnv } from '../config/env.js';
import { createLogger } from '../config/logger.js';
import { User } from '../models/User.js';
import { hashPassword } from '../utils/crypto.js';

const seedSchema = z.object({
  ADMIN_NAME: z.string().trim().min(2).max(80),
  ADMIN_EMAIL: z.string().trim().email().toLowerCase(),
  ADMIN_PASSWORD: z
    .string()
    .min(12, 'ADMIN_PASSWORD must be at least 12 characters')
    .refine(
      (val) => Buffer.byteLength(val, 'utf8') <= 72,
      'ADMIN_PASSWORD cannot exceed 72 bytes'
    )
    .refine((val) => /[A-Z]/.test(val), 'ADMIN_PASSWORD needs uppercase')
    .refine((val) => /[a-z]/.test(val), 'ADMIN_PASSWORD needs lowercase')
    .refine((val) => /\d/.test(val), 'ADMIN_PASSWORD needs a digit'),
});

async function run() {
  const envConfig = parseEnv(process.env);
  const logger = createLogger({ level: 'info' });
  const parsed = seedSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Invalid admin seed env vars: ${parsed.error.issues.map((i) => i.message).join(', ')}`
    );
  }

  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = parsed.data;
  await connectDatabase(envConfig.MONGODB_URI);

  try {
    const passwordHash = await hashPassword(ADMIN_PASSWORD);
    const existing = await User.findOne({ email: ADMIN_EMAIL });
    if (existing) {
      existing.name = ADMIN_NAME;
      existing.passwordHash = passwordHash;
      existing.role = 'admin';
      existing.isVerified = true;
      existing.isActive = true;
      existing.tokenVersion += 1;
      await existing.save();
      logger.info({ email: ADMIN_EMAIL }, 'Admin account updated');
    } else {
      await User.create({
        name: ADMIN_NAME,
        email: ADMIN_EMAIL,
        passwordHash,
        role: 'admin',
        isVerified: true,
        isActive: true,
      });
      logger.info({ email: ADMIN_EMAIL }, 'Admin account seeded');
    }
  } finally {
    await disconnectDatabase();
  }
}

run().catch((err) => {
  console.error(`Admin seed failed (${err?.name || 'Error'})`);
  process.exit(1);
});
