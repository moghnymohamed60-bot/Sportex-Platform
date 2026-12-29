import { services } from '@/server/app';
import { createDispatcher } from '@/server/http/dispatch';
import { routes } from '@/server/routes';

let dispatch: ReturnType<typeof createDispatcher> | undefined;
const handler = (request: Request) => (dispatch ??= createDispatcher(services(), routes))(request);

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
