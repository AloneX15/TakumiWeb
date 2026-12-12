import { noticeSeen } from '$lib/server/notice-cookie';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ cookies, locals }) => ({ user: locals.user, cookieNotice: !noticeSeen(cookies) });
