import { afterAll, expect, it } from 'vitest';
import { z } from 'zod';
import { apiErrorSchema } from '@/shared';
import { AppError } from '@/server/errors';
import { forEveryone } from '@/server/http/route';
import { request, startApp } from './test-app';

const { app } = startApp({}, [
  forEveryone.get('/fail/business', {}, () => {
    throw new AppError('SLOT_TAKEN', 'This time was just booked.');
  }),
  forEveryone.get('/fail/crash', {}, () => {
    throw new Error('secret detail');
  }),
  forEveryone.post(
    '/fail/fields',
    { body: z.object({ visitor: z.object({ age: z.number() }) }) },
    () => ({}),
  ),
]);
afterAll(() => app.close());

it('returns every error in the shared shape', async () => {
  for (const [path, status, code] of [
    ['/api/v1/nothing-here', 404, 'NOT_FOUND'],
    ['/api/v1/fail/business', 409, 'SLOT_TAKEN'],
    ['/api/v1/fail/crash', 500, 'INTERNAL'],
  ] as const) {
    const { body } = await request(app).get(path).expect(status);
    expect(apiErrorSchema.parse(body).code).toBe(code);
    expect(JSON.stringify(body)).not.toContain('secret');
  }
});

it('names the invalid fields', async () => {
  const { body } = await request(app)
    .post('/api/v1/fail/fields')
    .send({ visitor: { age: 'x' } })
    .expect(400);
  expect(body).toMatchObject({
    code: 'VALIDATION_FAILED',
    fields: { 'visitor.age': expect.any(String) },
  });
});

it('answers a wrong method like an unknown address', async () => {
  await request(app).delete('/api/v1/fail/business').expect(404);
});
