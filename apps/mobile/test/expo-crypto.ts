import { randomBytes } from 'node:crypto';

export const getRandomBytes = (n: number) => new Uint8Array(randomBytes(n));
