import { z } from 'zod';
import {
  answerSchema,
  askDoctorSchema,
  caseQuerySchema,
  planDraftSchema,
  planSchema,
  recoveryQuerySchema,
  saveDiagnosisSchema,
  setClearanceSchema,
  taskDoneSchema,
  injurySummaryQuerySchema,
  sendInjurySummarySchema,
  uploadMedicalFileSchema,
} from '@/shared';
import { parse } from '../http/dispatch';
import { forRoles, HOUR } from '../http/route';

const doctor = forRoles('DOCTOR');
const member = forRoles('MEMBER');

/** Only doctors, and the player or parent. The coach and the admin have no way in here. */
export const medicalRoutes = [
  doctor.get('/doctor/desk', {}, ({ s, actor }) => s.doctor.desk(actor)),
  doctor.get('/doctor/cases', { query: caseQuerySchema }, ({ s, actor, query }) =>
    s.doctor.cases(actor, query),
  ),
  doctor.get('/doctor/reports/:id', {}, ({ s, actor, params }) =>
    s.doctor.report(actor, params.id),
  ),
  doctor.post('/doctor/reports/:id/case', { status: 200 }, ({ s, actor, params }) =>
    s.doctor.start(actor, params.id),
  ),
  doctor.get('/doctor/cases/:id', {}, ({ s, actor, params }) => s.doctor.get(actor, params.id)),
  doctor.put(
    '/doctor/cases/:id/diagnosis',
    { body: saveDiagnosisSchema },
    ({ s, actor, params, body }) => s.doctor.diagnose(actor, params.id, body),
  ),
  doctor.put('/doctor/cases/:id/plan', { body: planDraftSchema }, ({ s, actor, params, body }) =>
    s.doctor.saveDraft(actor, params.id, body),
  ),
  doctor.post(
    '/doctor/cases/:id/plan/send',
    { body: planSchema, status: 200 },
    ({ s, actor, params, body }) => s.doctor.sendPlan(actor, params.id, body),
  ),
  doctor.post(
    '/doctor/cases/:id/clearance',
    { body: setClearanceSchema, status: 200 },
    ({ s, actor, params, body }) => s.doctor.setClearance(actor, params.id, body.status),
  ),
  doctor.post(
    '/doctor/questions/:id/answer',
    { body: answerSchema },
    ({ s, actor, params, body }) => s.doctor.answer(actor, params.id, body.answer),
  ),
  doctor.get('/doctor/cases/:id/suggestion', {}, ({ s, actor, params }) =>
    s.doctor.suggestion(actor, params.id),
  ),
  doctor.post(
    '/doctor/cases/:id/files',
    { body: uploadMedicalFileSchema, limit: [60, HOUR] },
    ({ s, actor, params, body }) => s.medicalFiles.start(actor, params.id, body),
  ),
  doctor.post('/doctor/files/:id/uploaded', { status: 200 }, ({ s, actor, params }) =>
    s.medicalFiles.finish(actor, params.id),
  ),
  doctor.delete('/doctor/files/:id', {}, ({ s, actor, params }) =>
    s.medicalFiles.remove(actor, params.id),
  ),
  doctor.get('/doctor/injury-summary', { query: injurySummaryQuerySchema }, ({ s, actor, query }) =>
    s.reports.injuries(actor, query),
  ),
  doctor.post(
    '/doctor/injury-summary',
    { body: sendInjurySummarySchema, limit: [20, HOUR] },
    ({ s, actor, body }) => s.reports.sendInjuries(actor, body),
  ),

  member.get('/recovery', { query: recoveryQuerySchema }, ({ s, actor, query }) =>
    s.recovery.get(actor, query.member),
  ),
  member.post('/recovery/plans/:id/acknowledge', {}, ({ s, actor, params }) =>
    s.recovery.acknowledge(actor, params.id),
  ),
  member.put(
    '/recovery/plans/:id/tasks/:index',
    { body: taskDoneSchema },
    ({ s, actor, params, body }) =>
      s.recovery.setTask(
        actor,
        params.id,
        parse(z.coerce.number().int().min(0), params.index),
        body.done,
      ),
  ),
  member.post(
    '/recovery/plans/:id/questions',
    { body: askDoctorSchema, limit: [20, HOUR] },
    ({ s, actor, params, body }) => s.recovery.ask(actor, params.id, body.question),
  ),
];
