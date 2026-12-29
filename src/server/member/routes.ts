import {
  deleteAccountSchema,
  pageQuerySchema,
  photoUploadSchema,
  scheduleQuerySchema,
  setPhotoSchema,
  teamQuerySchema,
  updateSettingsSchema,
} from '@/shared';
import { forAnyRole, forRoles, MINUTE } from '../http/route';

const QUARTER = 15 * MINUTE;
const member = forRoles('MEMBER');

export const memberRoutes = [
  member.get('/home', {}, ({ s, actor }) => s.home.home(actor)),
  member.get('/services', {}, ({ s, actor }) => s.home.services(actor)),
  member.get('/schedule', { query: scheduleQuerySchema }, ({ s, actor, query }) =>
    s.training.schedule(actor, query.day),
  ),
  member.get('/dashboard', { query: teamQuerySchema }, ({ s, actor, query }) =>
    s.training.dashboard(actor, query.team),
  ),
  member.get('/standings', { query: teamQuerySchema }, ({ s, actor, query }) =>
    s.training.standings(actor, query.team),
  ),
  member.get('/members/me', {}, ({ s, actor }) => s.account.profile(actor)),
  member.post(
    '/members/me/photo-upload',
    { body: photoUploadSchema, limit: [20, QUARTER], status: 200 },
    ({ s, actor, body }) => s.account.photoUpload(actor, body.contentType),
  ),
  member.put('/members/me/photo', { body: setPhotoSchema }, ({ s, actor, body }) =>
    s.account.setPhoto(actor, body.key),
  ),
  member.delete('/members/me/photo', {}, ({ s, actor }) => s.account.removePhoto(actor)),
  member.post(
    '/members/me/export',
    { body: deleteAccountSchema, limit: [5, QUARTER], status: 200 },
    ({ s, actor, body }) => s.exports.export(actor, body.password),
  ),
  member.post(
    '/members/me/delete',
    { body: deleteAccountSchema, limit: [5, QUARTER] },
    async ({ s, actor, body, setSession }) => {
      await s.account.requestDeletion(actor, body.password);
      setSession(null);
    },
  ),

  forAnyRole.get('/announcements', { query: pageQuerySchema }, ({ s, actor, query }) =>
    s.news.announcements(actor, query),
  ),
  forAnyRole.get('/announcements/:id', {}, ({ s, actor, params }) =>
    s.news.announcement(actor, params.id),
  ),
  forAnyRole.get('/notifications', { query: pageQuerySchema }, ({ s, actor, query }) =>
    s.news.notifications(actor, query),
  ),
  forAnyRole.post('/notifications/read-all', {}, ({ s, actor }) => s.news.markRead(actor)),
  forAnyRole.post('/notifications/:id/read', {}, ({ s, actor, params }) =>
    s.news.markRead(actor, params.id),
  ),
  forAnyRole.get('/settings', {}, ({ s, actor }) => s.account.settings(actor)),
  forAnyRole.patch('/settings', { body: updateSettingsSchema }, ({ s, actor, body }) =>
    s.account.updateSettings(actor, body),
  ),
  forAnyRole.get('/club', {}, ({ s, actor }) => s.account.club(actor)),
];
