import { expect, vi } from 'vitest';
import type { LogInterface } from '../src/log';

export class MockConsole {
	private readonly stdout: unknown[][];
	private readonly stderr: unknown[][];

	constructor(log: LogInterface) {
		this.stdout = [];
		this.stderr = [];

		for (const method of ['info', 'debug'] as const) {
			vi.spyOn(log, method).mockImplementation((...args: unknown[]) => {
				this.stdout.push(args);
			});
		}

		for (const method of ['warn', 'error', 'fatal'] as const) {
			vi.spyOn(log, method).mockImplementation((...args: unknown[]) => {
				this.stderr.push(args);
			});
		}
	}

	expectStdout(value: string): void {
		expect(this.stdout.map((args) => args.join(' ')).join('\n')).toBe(value);
	}

	expectStderr(value: string): void {
		expect(this.stderr.map((args) => args.join(' ')).join('\n')).toBe(value);
	}

	expectStderrContains(value: string): void {
		expect(this.stderr.map((args) => args.join(' ')).join('\n')).toContain(
			value
		);
	}
}
