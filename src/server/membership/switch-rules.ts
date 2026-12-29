import { ageOn, mainMemberAge, type SwitchRequest } from '@/shared';
import type { Document, Member, MembershipSwitchRequest } from '../../generated/mysql/client';
import { isoDay } from '../member/member-context';

export type SwitchRow = MembershipSwitchRequest & { documents: Document[] };

export const canSwitch = (member: Member, today: string) =>
  member.type === 'AFFILIATE' && ageOn(today, isoDay(member.birthDate)) >= mainMemberAge;

export const switchRequestView = (row: SwitchRow): SwitchRequest => ({
  reference: row.reference,
  status: row.status,
  submittedAt: row.createdAt.toISOString(),
  documents: row.documents.length,
  note: row.reviewNote,
});
