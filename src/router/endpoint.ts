import {
	Router as ExpressRouter,
	Response as ExpressResponse,
	NextFunction as ExpressNextFunction,
} from 'express';
import { Buffer } from 'buffer';

import { ObjectSanitizer } from 'valsan/object-sanitizer';

import { BaseApiRoute } from './base';
import { validateRequest } from './validation-middleware';
import {
	BadRequestError,
	ForbiddenError,
	HTTPError,
	UnauthorizedError,
	UnprocessableEntityError,
} from '../error';
import { ArrayValSan, ObjectValSan } from 'valsan';
import { AuthenticatedRequest } from '../authentication/authenticated-request';

export type ApiRequest = AuthenticatedRequest;
export type ApiResponse = ExpressResponse;
export type ApiNextFunction = ExpressNextFunction;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ApiResponseObject = { [key: string]: any };

export type ApiResponseData =
	string | Buffer | ApiResponseObject | ApiResponseObject[];

export enum EndpointMethod {
	GET = 'get',
	POST = 'post',
	PUT = 'put',
	DELETE = 'delete',
	PATCH = 'patch',
}

export abstract class BaseApiEndpoint extends BaseApiRoute {
	override routeType = 'endpoint' as const;
	override path = '';
	public tag?: string;
	public method: EndpointMethod = EndpointMethod.GET;
	public statusCode: number = 200;

	public body?: ObjectSanitizer | ObjectValSan;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	public bodyExample?: any;

	public query?: ObjectSanitizer | ObjectValSan;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	public queryExample?: any;

	public params?: ObjectSanitizer | ObjectValSan;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	public paramsExample?: any;

	public headers?: ObjectSanitizer | ObjectValSan;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	public headersExample?: any;

	public response?: ObjectSanitizer | ObjectValSan | ArrayValSan;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	public responseExample?: any;

	public getErrors(): { [key: string]: HTTPError } {
		return {
			parse: new BadRequestError(),
			validation: new UnprocessableEntityError(),
		};
	}

	public getTag(): string {
		// Determine tag from router if available, fallback to class name
		return this.tag || this.constructor.name.replace(/Endpoint$/, '');
	}

	public override async register(
		parentRouter: ExpressRouter,
		parentPath: string
	): Promise<void> {
		await super.register(parentRouter, parentPath);

		if (!this.name) {
			this.name = this.constructor.name.replace(/Endpoint$/, '');
		}

		this.registerRoutePath(parentPath);

		// Collect middleware including authentication
		const endpointMiddleware = [...this.middleware];

		// Add authentication middleware based on effective authentication
		// This implements the cascading: endpoint → router → server
		const effectiveAuth = this.getEffectiveAuthentication();
		if (effectiveAuth) {
			endpointMiddleware.push(effectiveAuth.getMiddleware());
		}

		const authorization = this.getEffectiveAuthorizationRequirement();
		if (authorization) {
			const authorizer = this.getEffectiveAuthorizationService();
			if (!authorizer) {
				throw new Error(
					'Authorization is configured but no authorizer is available'
				);
			}

			endpointMiddleware.push(
				async (
					request: ApiRequest,
					_response: ApiResponse,
					next: ApiNextFunction
				) => {
					const principal = request.principal;
					if (!principal) {
						this.logAuthorization(
							'warn',
							'authorization.missing-principal',
							request
						);
						throw new UnauthorizedError(
							'An authenticated principal is required'
						);
					}

					let result;
					try {
						result = await authorizer.evaluate({
							...authorization,
							principal,
						});
					}
					catch (error) {
						this.logAuthorization('error', 'authorization.error', request, {
							...authorization,
							error,
						});
						throw error;
					}

					if (!result.allowed) {
						this.logAuthorization('warn', 'authorization.denied', request, {
							...authorization,
							reason: result.reason,
						});

						// eslint-disable-next-line max-len
						throw new ForbiddenError(result.reason || 'Authorization denied');
					}

					this.logAuthorization('info', 'authorization.allowed', request, {
						...authorization,
					});
					return next();
				}
			);
		}

		// Register with middleware (if any) before the handler
		if (endpointMiddleware.length > 0) {
			parentRouter[this.method](
				this.path,
				...endpointMiddleware,
				this.handleWrapper.bind(this)
			);
		}
		else {
			parentRouter[this.method](this.path, this.handleWrapper.bind(this));
		}
	}

	public async handleWrapper(
		request: ApiRequest,
		response: ApiResponse,
		next: ApiNextFunction
	): Promise<ApiResponse> {
		await this.checkRequest(request);
		const data = await this.handle(request, response, next);

		response.status(this.statusCode);
		return response.send(data);
	}

	public abstract handle(
		request: ApiRequest,
		response: ApiResponse,
		next: ApiNextFunction
	): Promise<ApiResponseData>;

	public async checkRequest(request: ApiRequest): Promise<void> {
		// Validate request parts (body, query, params, headers)
		// 	if sanitizers are present
		await validateRequest(this, request);
	}
}

export type ApiEndpoint = new (
	...params: ConstructorParameters<typeof BaseApiEndpoint>
) => BaseApiEndpoint;
