import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTransport } from 'nodemailer';
import type { Config } from '../config';
import { createLogger } from '../logger';

export interface Email {
  to: string;
  subject: string;
  text: string;
}

/** The rest of the API depends on this class, so the provider can change here alone. */
export abstract class EmailService {
  abstract send(email: Email): Promise<void>;
}

export class SmtpEmailService extends EmailService {
  private readonly transport;

  constructor(private readonly config: Config) {
    super();
    this.transport = createTransport(config.SMTP_URL);
  }

  async send(email: Email) {
    await this.transport.sendMail({ from: this.config.MAIL_FROM, ...email });
  }
}

/** Writes each email to a text file, for development without a mail server. */
export class FileEmailService extends EmailService {
  private readonly logger = createLogger(FileEmailService.name);

  constructor(private readonly folder: string) {
    super();
  }

  async send({ to, subject, text }: Email) {
    const time = new Date().toISOString().replace(/[:.]/g, '-');
    const name = `${time} ${to.replace(/[^\w.@-]/g, '_')} ${randomUUID().slice(0, 4)}.txt`;
    const file = path.resolve(this.folder, name);
    await mkdir(this.folder, { recursive: true });
    await writeFile(file, `To: ${to}\nSubject: ${subject}\n\n${text}\n`);
    this.logger.log(`Email saved: ${file}`);
  }
}
