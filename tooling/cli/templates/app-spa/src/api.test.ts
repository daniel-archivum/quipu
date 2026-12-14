import { describe, expect, it } from 'vitest';
import { health } from './api';

describe('health', () => {
  it('returns the API status', async () => {
    const fake = (async () => new Response(JSON.stringify({ status: 'ok' }))) as typeof fetch;
    await expect(health(fake)).resolves.toBe('ok');
  });

  it('fails loudly when the API fails', async () => {
    const fake = (async () => new Response('', { status: 503 })) as typeof fetch;
    await expect(health(fake)).rejects.toThrow('503');
  });
});
