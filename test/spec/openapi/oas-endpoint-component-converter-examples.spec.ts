import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	ArrayValSan,
	EmailValidator,
	ObjectSanitizer,
	ObjectValSan,
	TrimSanitizer,
} from 'valsan';
import { OasEndpointComponentConverter } from '@/oas/oas-endpoint-component-converter';
import { PostEndpoint } from '@/router/endpoints/post-endpoint';
// eslint-disable-next-line max-len
import { CreateUserEndpoint } from '../../../examples/complete-example/users/create-user-endpoint';
import { NameValSan } from '../../../examples/complete-example/users/name-valsan';

class ExampleEndpoint extends PostEndpoint {
	override name = 'ExampleEndpoint';

	async handle() {
		return {};
	}
}

describe('OasEndpointComponentConverter - valsan examples', () => {
	let converter: OasEndpointComponentConverter;
	let endpoint: ExampleEndpoint;

	beforeEach(() => {
		converter = new OasEndpointComponentConverter();
		endpoint = new ExampleEndpoint();
	});

	it('generates body and array response examples from nested valsans', () => {
		const user = new ObjectValSan({
			schema: {
				email: new EmailValidator({ example: 'nested@example.com' }),
			},
		});

		endpoint.body = new ObjectValSan({
			schema: { user },
		});
		endpoint.response = new ArrayValSan({ schema: user });

		const schemas = converter.getSchemas(endpoint);

		expect(schemas['ExampleEndpointBody'].example).toEqual({
			user: { email: 'nested@example.com' },
		});
		expect(schemas['ExampleEndpointBody'].properties?.['user']).toHaveProperty(
			'example',
			{ email: 'nested@example.com' }
		);
		expect(schemas['ExampleEndpointResponse'].example).toEqual([
			{ email: 'nested@example.com' },
		]);
		expect(schemas['ExampleEndpointResponse'].items).toHaveProperty('example', {
			email: 'nested@example.com',
		});
	});

	it('uses configured valsan examples before nested examples', () => {
		const field = new EmailValidator({ example: 'field@example.com' });

		endpoint.body = new ObjectValSan({
			schema: { email: field },
			example: { email: 'body@example.com' },
		});
		endpoint.response = new ArrayValSan({
			schema: field,
			example: ['response@example.com', 'another@example.com'],
		});

		const schemas = converter.getSchemas(endpoint);

		expect(schemas['ExampleEndpointBody'].example).toEqual({
			email: 'body@example.com',
		});
		expect(schemas['ExampleEndpointBody'].properties?.['email']).toHaveProperty(
			'example',
			'field@example.com'
		);
		expect(schemas['ExampleEndpointResponse'].example).toEqual([
			'response@example.com',
			'another@example.com',
		]);
		expect(schemas['ExampleEndpointResponse'].items).toHaveProperty(
			'example',
			'field@example.com'
		);
	});

	it('prefers endpoint examples without calling the valsan example methods', () => {
		const body = new ObjectValSan({ schema: {}, example: {} });
		const response = new ArrayValSan({
			schema: new TrimSanitizer(),
			example: [],
		});
		const getBodyExample = vi.spyOn(body, 'getExample');
		const getResponseExample = vi.spyOn(response, 'getExample');

		endpoint.body = body;
		endpoint.bodyExample = { explicit: 'body' };
		endpoint.response = response;
		endpoint.responseExample = ['explicit response'];

		const schemas = converter.getSchemas(endpoint);

		expect(schemas['ExampleEndpointBody'].example).toBe(endpoint.bodyExample);
		expect(schemas['ExampleEndpointResponse'].example).toBe(
			endpoint.responseExample
		);
		expect(getBodyExample).not.toHaveBeenCalled();
		expect(getResponseExample).not.toHaveBeenCalled();
	});

	it.each([
		['null', null],
		['false', false],
		['zero', 0],
		['an empty string', ''],
	])('preserves %s as an explicit endpoint example', (_name, example) => {
		endpoint.body = new ObjectValSan({
			schema: {},
			example: { generated: true },
		});
		endpoint.bodyExample = example;
		endpoint.response = new ArrayValSan({
			schema: new TrimSanitizer(),
			example: ['generated'],
		});
		endpoint.responseExample = example;

		const schemas = converter.getSchemas(endpoint);

		expect(schemas['ExampleEndpointBody']).toHaveProperty('example', example);
		expect(schemas['ExampleEndpointResponse']).toHaveProperty(
			'example',
			example
		);
	});

	it('preserves falsy examples from the valsan itself', () => {
		endpoint.body = new ObjectValSan({ schema: {}, example: false });
		endpoint.response = new ArrayValSan({
			schema: new TrimSanitizer(),
			example: [],
		});

		const schemas = converter.getSchemas(endpoint);

		expect(schemas['ExampleEndpointBody']).toHaveProperty('example', false);
		expect(schemas['ExampleEndpointResponse']).toHaveProperty('example', []);
	});

	it('falls back when an endpoint example is undefined', () => {
		endpoint.body = new ObjectValSan({
			schema: {},
			example: { generated: true },
		});
		endpoint.bodyExample = undefined;
		endpoint.response = new ArrayValSan({
			schema: new TrimSanitizer(),
			example: ['generated'],
		});
		endpoint.responseExample = undefined;

		const schemas = converter.getSchemas(endpoint);

		expect(schemas['ExampleEndpointBody'].example).toEqual({
			generated: true,
		});
		expect(schemas['ExampleEndpointResponse'].example).toEqual(['generated']);
	});

	it('omits absent examples and does not invent schemas without valsans', () => {
		endpoint.body = new ObjectValSan({
			schema: { name: new TrimSanitizer() },
		});
		endpoint.response = new ArrayValSan({ schema: new TrimSanitizer() });

		const schemas = converter.getSchemas(endpoint);

		expect(schemas['ExampleEndpointBody']).not.toHaveProperty('example');
		expect(schemas['ExampleEndpointResponse']).not.toHaveProperty('example');
		expect(
			schemas['ExampleEndpointBody'].properties?.['name']
		).not.toHaveProperty('example');
		expect(schemas['ExampleEndpointResponse'].items).not.toHaveProperty(
			'example'
		);

		delete endpoint.body;
		delete endpoint.response;
		endpoint.bodyExample = { ignored: true };
		endpoint.responseExample = ['ignored'];

		expect(new OasEndpointComponentConverter().getSchemas(endpoint)).toEqual(
			{}
		);
	});

	it('supports legacy ObjectSanitizer examples and explicit overrides', () => {
		const schema = {
			email: new EmailValidator({ example: 'field@example.com' }),
		};
		const legacy = Object.assign(new ObjectSanitizer(schema), {
			example: { email: 'legacy@example.com' },
		});

		endpoint.body = legacy;
		endpoint.response = new ObjectSanitizer(schema);

		let schemas = converter.getSchemas(endpoint);

		expect(schemas['ExampleEndpointBody'].example).toEqual({
			email: 'legacy@example.com',
		});
		expect(schemas['ExampleEndpointResponse']).not.toHaveProperty('example');
		expect(
			schemas['ExampleEndpointResponse'].properties?.['email']
		).toHaveProperty('example', 'field@example.com');

		endpoint.bodyExample = { email: 'explicit@example.com' };
		schemas = new OasEndpointComponentConverter().getSchemas(endpoint);

		expect(schemas['ExampleEndpointBody'].example).toEqual({
			email: 'explicit@example.com',
		});
	});

	it('prefers getExample over an example property when both exist', () => {
		const getExample = vi.fn(() => ({ email: 'method@example.com' }));
		const sanitizer = Object.assign(new ObjectSanitizer({}), {
			getExample,
			example: { email: 'property@example.com' },
		});
		endpoint.body = sanitizer;

		const schemas = converter.getSchemas(endpoint);

		expect(schemas['ExampleEndpointBody'].example).toEqual({
			email: 'method@example.com',
		});
		expect(getExample).toHaveBeenCalledOnce();
	});
});

describe('Complete example - valsan examples', () => {
	it('documents create-user body examples from its field valsans', () => {
		const endpoint = new CreateUserEndpoint();
		endpoint.name = 'CreateUser';

		const schemas = new OasEndpointComponentConverter().getSchemas(endpoint);

		expect(endpoint.bodyExample).toBeUndefined();
		expect(schemas['CreateUserBody'].example).toEqual({
			name: 'John Creation',
			email: 'create-user@example.com',
		});
		expect(schemas['CreateUserBody'].properties?.['name']).toHaveProperty(
			'example',
			'John Creation'
		);
		expect(schemas['CreateUserBody'].properties?.['email']).toHaveProperty(
			'example',
			'create-user@example.com'
		);
		expect(schemas['CreateUserResponse'].example).toEqual({
			id: 3,
			name: 'John Doe',
			email: 'john@example.com',
			created: expect.any(Date),
		});
	});

	it('accepts NameValSan options and preserves validation', async () => {
		const name = new NameValSan({ example: 'Custom name' });

		expect(name.getExample()).toBe('Custom name');
		expect(new NameValSan().getExample()).toBeUndefined();
		expect(await name.run('  Alice  ')).toEqual({
			success: true,
			data: 'Alice',
			errors: [],
		});
		expect(await name.run('   ')).toMatchObject({ success: false });
		expect(await name.run('a'.repeat(51))).toMatchObject({ success: false });
		expect(await name.run('a'.repeat(50))).toMatchObject({ success: true });
	});
});
