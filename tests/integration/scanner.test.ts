import { createServer, type Server } from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { ClamAvScanner, hasType } from '@/server/documents/file-scanner';

let server: Server | undefined;
afterEach(() => new Promise((done) => (server ? server.close(done) : done(undefined))));

/** Speaks the part of the ClamAV protocol that we use. */
async function clamd(answer: string) {
  const received: Buffer[] = [];
  server = createServer({ allowHalfOpen: true }, (socket) => {
    socket.on('data', (data) => received.push(Buffer.from(data)));
    socket.on('end', () => socket.end(answer));
  });
  await new Promise<void>((done) => server?.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  return { scanner: new ClamAvScanner(`tcp://127.0.0.1:${port}`), received };
}

it('sends the file to ClamAV and reads its answer', async () => {
  const { scanner, received } = await clamd('stream: OK\0');
  expect(await scanner.isClean(Buffer.from('hello'))).toBe(true);
  expect(Buffer.concat(received)).toEqual(
    Buffer.from('zINSTREAM\0\0\0\0\x05hello\0\0\0\0', 'latin1'),
  );
});

it('reports a virus', async () => {
  const { scanner } = await clamd('stream: Eicar-Test-Signature FOUND\0');
  expect(await scanner.isClean(Buffer.from('x'))).toBe(false);
});

it('never calls a file clean when the scan did not work', async () => {
  const { scanner } = await clamd('INSTREAM size limit exceeded. ERROR\0');
  await expect(scanner.isClean(Buffer.from('x'))).rejects.toThrow(/no result/);
  await expect(new ClamAvScanner('tcp://127.0.0.1:1').isClean(Buffer.from('x'))).rejects.toThrow();
});

it('knows a file by its first bytes', () => {
  const pdf = Buffer.from('%PDF-1.7 ...');
  expect(hasType(pdf, 'application/pdf')).toBe(true);
  expect(hasType(pdf, 'image/png')).toBe(false);
  expect(hasType(Buffer.from('\x89PNG\r\n\x1a\n...', 'latin1'), 'image/png')).toBe(true);
  expect(hasType(Buffer.from('\xff\xd8\xff\xe0', 'latin1'), 'image/jpeg')).toBe(true);
  expect(hasType(Buffer.from('RIFF1234WEBPVP8'), 'image/webp')).toBe(true);
  expect(hasType(new Uint8Array(), 'image/jpeg')).toBe(false);
});
