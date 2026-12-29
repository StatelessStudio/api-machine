import { BearerAuthenticationScheme } from '@/authentication';
import { BaseApiEndpoint, BaseApiRouter } from '@/router';
import { LogInterface } from '@/log';

export const testLog: LogInterface = {
	...console,
	// eslint-disable-next-line no-console
	fatal: console.error,
};

export class AuthenticatedEndpoint extends BaseApiEndpoint {
	override path = '/test';

	async handle() {
		return { ok: true };
	}
}

export class ProtectedRouter extends BaseApiRouter {
	override path = '/protected';
	override authentication = new BearerAuthenticationScheme({
		checkToken: async (token: string) => token === 'validtoken',
		log: testLog,
	});

	async routes() {
		return [AuthenticatedEndpoint];
	}
}
