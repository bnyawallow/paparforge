import crypto from 'crypto';

// Read signing key from server environment; generate an ephemeral process-scoped fallback when unset.
export const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
