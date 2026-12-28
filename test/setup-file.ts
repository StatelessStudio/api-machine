import { afterAll, beforeAll } from 'vitest';
import { server } from './test-server';

beforeAll(async () => {
	await server.start();
});

afterAll(async () => {
	await server.stop();
});
