import { connect } from 'node:net';
import type { DocumentFileType } from '@/shared';

/** Looks for viruses. A scan that can't run throws, so an unchecked file is never accepted. */
export abstract class FileScanner {
  abstract isClean(file: Uint8Array): Promise<boolean>;
}

/** Talks to a ClamAV server with its INSTREAM command. */
export class ClamAvScanner extends FileScanner {
  private readonly host: string;
  private readonly port: number;

  constructor(url: string) {
    super();
    const { hostname, port } = new URL(url);
    this.host = hostname;
    this.port = Number(port || 3310);
  }

  isClean(file: Uint8Array): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const socket = connect(this.port, this.host);
      let answer = '';
      socket.setTimeout(10_000, () => socket.destroy(new Error('The virus scan took too long')));
      socket.on('error', reject);
      socket.on('data', (data) => (answer += data.toString()));
      socket.on('close', () => {
        if (answer.startsWith('stream: OK')) resolve(true);
        else if (/^stream: .* FOUND/.test(answer)) resolve(false);
        else reject(new Error(`The virus scan gave no result: ${answer.slice(0, 100)}`));
      });
      const size = Buffer.alloc(4);
      size.writeUInt32BE(file.length);
      socket.write('zINSTREAM\0');
      socket.write(size);
      socket.write(file);
      // An empty chunk ends the file.
      socket.end(Buffer.alloc(4));
    });
  }
}

/** For development without ClamAV. It only knows the standard test file for virus scanners. */
export class DemoScanner extends FileScanner {
  async isClean(file: Uint8Array) {
    return !Buffer.from(file).includes('EICAR-STANDARD-ANTIVIRUS-TEST-FILE');
  }
}

const starts = (file: Uint8Array, text: string, at = 0) =>
  Buffer.from(file.subarray(at, at + text.length)).toString('latin1') === text;

/** Reads the first bytes, because a name or a header can say anything. */
export function hasType(file: Uint8Array, type: DocumentFileType): boolean {
  switch (type) {
    case 'image/jpeg':
      return starts(file, '\xff\xd8\xff');
    case 'image/png':
      return starts(file, '\x89PNG\r\n\x1a\n');
    case 'image/webp':
      return starts(file, 'RIFF') && starts(file, 'WEBP', 8);
    case 'application/pdf':
      return starts(file, '%PDF-');
  }
}
