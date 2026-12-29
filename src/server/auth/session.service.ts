import { createHash, randomBytes } from 'node:crypto';
import type { Role } from '@/shared';
import type { Database } from '../db/database';
import type { Actor } from './actor';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** A cookie is replaced after this time, so that a copied one soon stops working. */
const ROTATE_AFTER = 15 * MINUTE;
/** Requests that left the browser just before the change still carry the old cookie. */
const GRACE = MINUTE;

/** Staff open medical records and the gate, often on shared computers. */
const lifetime = (role: Role) => (role === 'MEMBER' ? 30 * 24 * HOUR : 12 * HOUR);

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/** What the login cookie needs. */
export interface OpenedSession {
  token: string;
  expiresAt: Date;
}

export interface Device {
  ip: string;
  userAgent: string;
}

/** Logins of the website. The cookie holds a random token; the database holds its hash. */
export class SessionService {
  private readonly db;

  constructor(database: Database) {
    this.db = database.unscoped;
  }

  async open(user: { id: string; role: Role }, device: Device): Promise<OpenedSession> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + lifetime(user.role));
    await this.db.webSession.create({
      data: {
        userId: user.id,
        tokenHash: sha256(token),
        expiresAt,
        ip: device.ip.slice(0, 45),
        userAgent: device.userAgent.slice(0, 255),
      },
    });
    return { token, expiresAt };
  }

  /** Who is logged in. Read each time, so a removed account or a new role takes effect at once. */
  async actor(token: string | undefined): Promise<Actor | null> {
    const session = await this.find(token);
    return (
      session && { userId: session.userId, clubId: session.user.clubId, role: session.user.role }
    );
  }

  /** A new token when it is time for one, otherwise null. */
  async rotate(token: string): Promise<OpenedSession | null> {
    const session = await this.find(token);
    const now = new Date();
    if (!session || now.getTime() - session.rotatedAt.getTime() < ROTATE_AFTER) return null;
    const next = randomBytes(32).toString('base64url');
    const tokenHash = sha256(token);
    // When two requests arrive together, one of them makes the new token.
    const { count } = await this.db.webSession.updateMany({
      where: { id: session.id, tokenHash, revokedAt: null },
      data: { tokenHash: sha256(next), previousHash: tokenHash, rotatedAt: now },
    });
    return count === 1 ? { token: next, expiresAt: session.expiresAt } : null;
  }

  async close(token: string | undefined) {
    if (!token) return;
    const hash = sha256(token);
    await this.db.webSession.updateMany({
      where: { revokedAt: null, OR: [{ tokenHash: hash }, { previousHash: hash }] },
      data: { revokedAt: new Date() },
    });
  }

  private async find(token: string | undefined) {
    if (!token) return null;
    const hash = sha256(token);
    const session = await this.db.webSession.findFirst({
      where: {
        revokedAt: null,
        expiresAt: { gt: new Date() },
        OR: [{ tokenHash: hash }, { previousHash: hash }],
        user: { status: 'ACTIVE', deletedAt: null, club: { isActive: true } },
      },
      include: { user: { select: { clubId: true, role: true } } },
    });
    if (!session) return null;
    if (session.tokenHash !== hash && Date.now() - session.rotatedAt.getTime() > GRACE) {
      // Somebody still uses a replaced token. It may be stolen, so this login ends.
      await this.db.webSession.updateMany({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      return null;
    }
    return session;
  }
}
