import { isLegalPage, type LegalPage } from '$lib/legal';

export const match = (param: string): param is LegalPage => isLegalPage(param);
