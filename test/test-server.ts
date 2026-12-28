import { once } from 'node:events';
import { RestServer } from '../src';
import { BaseApiEndpoint, BaseApiRouter } from '../src/router';
import { UnauthorizedError } from '../src/error';
import { env } from './env';
import { MethodsRouter } from './spec/endpoint/endpoint-methods.server';
import { RoutingRouter } from './spec/endpoint/endpoint-routing.server';
// eslint-disable-next-line max-len
import { RequestResponseRouter } from './spec/endpoint/endpoint-request-response.server';

import { QueryParamsRouter } from './spec/endpoint/query-params.server';

import { HealthCheckRouter } from './spec/endpoint/health-check.server';
import { MiddlewareRouter } from './spec/router/middleware.server';
import { ProtectedRouter } from './spec/authentication/authentication.server';
import { ValidationRouter } from './spec/endpoint/validation.server';

export class TestRouter extends BaseApiRouter {
	override path = '/test';

	override async routes() {
		return [
			class extends BaseApiEndpoint {
				override async handle() {
					return { works: true };
				}
			},
			class extends BaseApiEndpoint {
				override path = '/error-test';

				override async handle() {
					throw new Error('Test error');

					// eslint-disable-next-line no-unreachable
					return {};
				}
			},
			class extends BaseApiEndpoint {
				override path = 'no-leading-slash';

				override async handle() {
					return { works: true };
				}
			},
			class extends BaseApiEndpoint {
				override path = '/full-path';

				override async handle() {
					return { fullPath: this.fullPath };
				}
			},
			class extends BaseApiEndpoint {
				override path = '/http-error-with-headers';

				override async handle() {
					throw new UnauthorizedError('Custom auth error', {
						realm: 'TestRealm',
						headers: {
							'X-Custom-Header': 'test-value',
						},
					});

					// eslint-disable-next-line no-unreachable
					return {};
				}
			},
		];
	}
}

export class TestRouterWithoutLeadingSlash extends BaseApiRouter {
	override path = 'test-without-leading-slash';

	override async routes() {
		return [
			class extends BaseApiEndpoint {
				override async handle() {
					return { works: true };
				}
			},
		];
	}
}

export class MainRouter extends BaseApiRouter {
	override path = '/';

	override async routes() {
		return [
			TestRouter,
			TestRouterWithoutLeadingSlash,
			MethodsRouter,
			RoutingRouter,
			RequestResponseRouter,
			QueryParamsRouter,
			HealthCheckRouter,
			MiddlewareRouter,
			ProtectedRouter,
			ValidationRouter,
		];
	}
}

export class TestServer extends RestServer {
	public override router = MainRouter;

	public override async stop(): Promise<void> {
		if (this.listener?.listening) {
			const closed = once(this.listener, 'close');
			await super.stop();
			await closed;
		}
	}
}

export const server = new TestServer({
	port: env.API_PORT,
});
