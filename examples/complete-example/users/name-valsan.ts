import {
	TrimSanitizer,
	ComposedValSan,
	LengthValidator,
	ValSanOptions,
} from 'valsan';

export class NameValSan extends ComposedValSan<string, string> {
	constructor(options: ValSanOptions = {}) {
		super(
			[
				new TrimSanitizer(),
				new LengthValidator({ minLength: 1, maxLength: 50 }),
			],
			options
		);
	}
}
