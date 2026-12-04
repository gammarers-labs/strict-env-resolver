import {
  StrictEnvResolver,
  StrictEnvValidationError,
  StrictEnvType,
  type StrictEnvValidationEntry,
} from '../src';

const expectResolveValidationError = <K extends string>(
  fn: () => unknown,
  key: K,
  expected: StrictEnvValidationEntry<K>,
): void => {
  expect(fn).toThrow(StrictEnvValidationError);
  try {
    fn();
    throw new Error('Expected resolve to throw');
  } catch (e) {
    expect(e).toBeInstanceOf(StrictEnvValidationError);
    const ve = e as StrictEnvValidationError<K>;
    expect(ve.errors).toHaveLength(1);
    expect(ve.errors[0]).toEqual(expected);
    expect(ve.keys).toEqual([key]);
  }
};

describe('StrictEnvResolver.resolve', () => {
  describe('string', () => {
    test('should default to String type when spec omitted', () => {
      expect(StrictEnvResolver.from({ TEST_STR: 'hello' }).resolve('TEST_STR')).toBe('hello');
    });

    test('should return value when set', () => {
      expect(StrictEnvResolver.from({ TEST_STR: 'test' }).resolve('TEST_STR', StrictEnvType.String)).toBe('test');
    });

    test('should return default when missing', () => {
      expect(StrictEnvResolver.from({}).resolve('TEST_STR', StrictEnvType.String, { default: 'fallback' })).toBe('fallback');
    });

    test('should return default when empty string', () => {
      expect(StrictEnvResolver.from({ TEST_STR: '' }).resolve('TEST_STR', StrictEnvType.String, { default: 'fallback' })).toBe('fallback');
    });

    test('should return empty string default when missing', () => {
      expect(StrictEnvResolver.from({}).resolve('TEST_STR', StrictEnvType.String, { default: '' })).toBe('');
    });

    test('should throw when missing and no default', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({}).resolve('TEST_STR', StrictEnvType.String),
        'TEST_STR',
        {
          key: 'TEST_STR',
          message: 'Missing required environment variable: TEST_STR',
          raw: undefined,
          kind: 'missing',
        },
      );
    });

    test('should return whitespace-only value as-is by default', () => {
      expect(StrictEnvResolver.from({ TEST_STR: '   ' }).resolve('TEST_STR', StrictEnvType.String)).toBe('   ');
    });

    test('should treat whitespace-only as missing when trim is true', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_STR: '   ' }).resolve('TEST_STR', StrictEnvType.String, { trim: true }),
        'TEST_STR',
        {
          key: 'TEST_STR',
          message: 'Missing required environment variable: TEST_STR',
          raw: '   ',
          kind: 'missing',
        },
      );
    });

    test('should return trimmed value when trim is true', () => {
      expect(StrictEnvResolver.from({ TEST_STR: '  hello  ' }).resolve('TEST_STR', StrictEnvType.String, { trim: true })).toBe('hello');
    });
  });

  describe('number', () => {
    test.each([
      ['42', 42],
      ['0', 0],
      ['-1', -1],
      ['007', 7],
      ['  42  ', 42],
      ['3.14', 3.14],
      ['1e5', 100000],
      ['+42', 42],
      ['0x10', 16],
    ] as const)('should parse valid number: %s → %s', (raw, expected) => {
      expect(StrictEnvResolver.from({ TEST_NUM: raw }).resolve('TEST_NUM', StrictEnvType.Number)).toBe(expected);
    });

    test('should return default when missing', () => {
      expect(StrictEnvResolver.from({}).resolve('TEST_NUM', StrictEnvType.Number, { default: 100 })).toBe(100);
    });

    test('should return default when empty string', () => {
      expect(StrictEnvResolver.from({ TEST_NUM: '' }).resolve('TEST_NUM', StrictEnvType.Number, { default: 100 })).toBe(100);
    });

    test('should throw when missing and no default', () => {
      expect(() => StrictEnvResolver.from({}).resolve('TEST_NUM', StrictEnvType.Number)).toThrow(
        'Missing required environment variable: TEST_NUM',
      );
    });

    test.each([
      'not-a-number',
      'Infinity',
      '-Infinity',
      'NaN',
    ])('should reject non-finite number: %s', (raw) => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NUM: raw }).resolve('TEST_NUM', StrictEnvType.Number),
        'TEST_NUM',
        {
          key: 'TEST_NUM',
          message: `Env TEST_NUM: expected number, got "${raw}"`,
          raw,
          kind: 'invalid_number',
        },
      );
    });

    test('should treat whitespace-only as missing', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NUM: '   ' }).resolve('TEST_NUM', StrictEnvType.Number),
        'TEST_NUM',
        {
          key: 'TEST_NUM',
          message: 'Missing required environment variable: TEST_NUM',
          raw: '   ',
          kind: 'missing',
        },
      );
    });

    test('should reject when Number.isFinite returns false for digit string', () => {
      const isFiniteSpy = jest.spyOn(Number, 'isFinite').mockReturnValue(false);
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NUM: '42' }).resolve('TEST_NUM', StrictEnvType.Number),
        'TEST_NUM',
        {
          key: 'TEST_NUM',
          message: 'Env TEST_NUM: expected number, got "42"',
          raw: '42',
          kind: 'invalid_number',
        },
      );
      isFiniteSpy.mockRestore();
    });

    test('should accept value within Number constraints', () => {
      expect(StrictEnvResolver.from({ TEST_NUM: '10' }).resolve('TEST_NUM', StrictEnvType.Number({ min: 1, max: 100 }))).toBe(10);
    });

    test('should reject value below min', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NUM: '0' }).resolve('TEST_NUM', StrictEnvType.Number({ min: 1 })),
        'TEST_NUM',
        {
          key: 'TEST_NUM',
          message: 'Env TEST_NUM: must be >= 1, got 0',
          raw: '0',
          kind: 'invalid_number',
        },
      );
    });

    test('should reject value above max', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NUM: '101' }).resolve('TEST_NUM', StrictEnvType.Number({ max: 100 })),
        'TEST_NUM',
        {
          key: 'TEST_NUM',
          message: 'Env TEST_NUM: must be <= 100, got 101',
          raw: '101',
          kind: 'invalid_number',
        },
      );
    });

    test('should reject non-integer when integer constraint is set', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NUM: '3.14' }).resolve('TEST_NUM', StrictEnvType.Number({ integer: true })),
        'TEST_NUM',
        {
          key: 'TEST_NUM',
          message: 'Env TEST_NUM: expected integer, got "3.14"',
          raw: '3.14',
          kind: 'invalid_number',
        },
      );
    });

    test('should reject non-integer default when missing', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({}).resolve('TEST_NUM', StrictEnvType.Number({ integer: true }), { default: 1.5 }),
        'TEST_NUM',
        {
          key: 'TEST_NUM',
          message: 'Env TEST_NUM: expected integer, got "1.5"',
          raw: '1.5',
          kind: 'invalid_number',
        },
      );
    });

    test.each([
      ['NaN', Number.NaN],
      ['Infinity', Number.POSITIVE_INFINITY],
      ['-Infinity', Number.NEGATIVE_INFINITY],
    ] as const)('should reject non-finite default %s when missing', (label, defaultValue) => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({}).resolve('TEST_NUM', StrictEnvType.Number, { default: defaultValue }),
        'TEST_NUM',
        {
          key: 'TEST_NUM',
          message: `Env TEST_NUM: expected number, got "${label}"`,
          raw: label,
          kind: 'invalid_number',
        },
      );
    });

    test('should reject value at exclusiveMin', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NUM: '0' }).resolve('TEST_NUM', StrictEnvType.Number({ exclusiveMin: 0 })),
        'TEST_NUM',
        {
          key: 'TEST_NUM',
          message: 'Env TEST_NUM: must be > 0, got 0',
          raw: '0',
          kind: 'invalid_number',
        },
      );
    });

    test('should accept value above exclusiveMin', () => {
      expect(StrictEnvResolver.from({ TEST_NUM: '0.1' }).resolve('TEST_NUM', StrictEnvType.Number({ exclusiveMin: 0 }))).toBe(0.1);
    });

    test('should reject value at exclusiveMax', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NUM: '0' }).resolve('TEST_NUM', StrictEnvType.Number({ exclusiveMax: 0 })),
        'TEST_NUM',
        {
          key: 'TEST_NUM',
          message: 'Env TEST_NUM: must be < 0, got 0',
          raw: '0',
          kind: 'invalid_number',
        },
      );
    });

    test('should accept value below exclusiveMax', () => {
      expect(StrictEnvResolver.from({ TEST_NUM: '-0.1' }).resolve('TEST_NUM', StrictEnvType.Number({ exclusiveMax: 0 }))).toBe(-0.1);
    });
  });

  describe('Number.Integer', () => {
    test.each([
      ['-1', -1],
      ['0', 0],
      ['42', 42],
      ['  7  ', 7],
    ] as const)('should accept integer: %s → %s', (raw, expected) => {
      expect(StrictEnvResolver.from({ TEST_INT: raw }).resolve('TEST_INT', StrictEnvType.Number.Integer)).toBe(expected);
    });

    test('should reject float with integer message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_INT: '1.5' }).resolve('TEST_INT', StrictEnvType.Number.Integer),
        'TEST_INT',
        {
          key: 'TEST_INT',
          message: 'Env TEST_INT: expected integer, got "1.5"',
          raw: '1.5',
          kind: 'invalid_number',
        },
      );
    });
  });

  describe('Number.PositiveInteger', () => {
    test.each([
      ['1', 1],
      ['42', 42],
      ['  7  ', 7],
    ] as const)('should accept positive integer: %s → %s', (raw, expected) => {
      expect(StrictEnvResolver.from({ TEST_POS: raw }).resolve('TEST_POS', StrictEnvType.Number.PositiveInteger)).toBe(expected);
    });

    test.each(['0', '-1', '3.14', '1.5'])('should reject non-positive-integer: %s', (raw) => {
      expect(() => StrictEnvResolver.from({ TEST_POS: raw }).resolve('TEST_POS', StrictEnvType.Number.PositiveInteger)).toThrow(
        StrictEnvValidationError,
      );
    });

    test('should reject zero with min message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_POS: '0' }).resolve('TEST_POS', StrictEnvType.Number.PositiveInteger),
        'TEST_POS',
        {
          key: 'TEST_POS',
          message: 'Env TEST_POS: must be >= 1, got 0',
          raw: '0',
          kind: 'invalid_number',
        },
      );
    });

    test('should reject float with integer message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_POS: '1.5' }).resolve('TEST_POS', StrictEnvType.Number.PositiveInteger),
        'TEST_POS',
        {
          key: 'TEST_POS',
          message: 'Env TEST_POS: expected integer, got "1.5"',
          raw: '1.5',
          kind: 'invalid_number',
        },
      );
    });

    test('should return default when missing', () => {
      expect(StrictEnvResolver.from({}).resolve('TEST_POS', StrictEnvType.Number.PositiveInteger, { default: 1 })).toBe(1);
    });
  });

  describe('Number.NegativeInteger', () => {
    test.each([
      ['-1', -1],
      ['-42', -42],
      ['  -7  ', -7],
    ] as const)('should accept negative integer: %s → %s', (raw, expected) => {
      expect(StrictEnvResolver.from({ TEST_NEG: raw }).resolve('TEST_NEG', StrictEnvType.Number.NegativeInteger)).toBe(expected);
    });

    test.each(['0', '1', '-3.14', '-1.5'])('should reject non-negative-integer: %s', (raw) => {
      expect(() => StrictEnvResolver.from({ TEST_NEG: raw }).resolve('TEST_NEG', StrictEnvType.Number.NegativeInteger)).toThrow(
        StrictEnvValidationError,
      );
    });

    test('should reject zero with max message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NEG: '0' }).resolve('TEST_NEG', StrictEnvType.Number.NegativeInteger),
        'TEST_NEG',
        {
          key: 'TEST_NEG',
          message: 'Env TEST_NEG: must be <= -1, got 0',
          raw: '0',
          kind: 'invalid_number',
        },
      );
    });

    test('should reject float with integer message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NEG: '-1.5' }).resolve('TEST_NEG', StrictEnvType.Number.NegativeInteger),
        'TEST_NEG',
        {
          key: 'TEST_NEG',
          message: 'Env TEST_NEG: expected integer, got "-1.5"',
          raw: '-1.5',
          kind: 'invalid_number',
        },
      );
    });

    test('should return default when missing', () => {
      expect(StrictEnvResolver.from({}).resolve('TEST_NEG', StrictEnvType.Number.NegativeInteger, { default: -1 })).toBe(-1);
    });
  });

  describe('Number.NonNegativeInteger', () => {
    test.each([
      ['0', 0],
      ['1', 1],
      ['  7  ', 7],
    ] as const)('should accept non-negative integer: %s → %s', (raw, expected) => {
      expect(StrictEnvResolver.from({ TEST_NNI: raw }).resolve('TEST_NNI', StrictEnvType.Number.NonNegativeInteger)).toBe(expected);
    });

    test('should reject negative with min message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NNI: '-1' }).resolve('TEST_NNI', StrictEnvType.Number.NonNegativeInteger),
        'TEST_NNI',
        {
          key: 'TEST_NNI',
          message: 'Env TEST_NNI: must be >= 0, got -1',
          raw: '-1',
          kind: 'invalid_number',
        },
      );
    });

    test('should reject float with integer message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NNI: '0.5' }).resolve('TEST_NNI', StrictEnvType.Number.NonNegativeInteger),
        'TEST_NNI',
        {
          key: 'TEST_NNI',
          message: 'Env TEST_NNI: expected integer, got "0.5"',
          raw: '0.5',
          kind: 'invalid_number',
        },
      );
    });
  });

  describe('Number.Positive', () => {
    test.each([
      ['0.1', 0.1],
      ['1', 1],
      ['3.14', 3.14],
    ] as const)('should accept positive number: %s → %s', (raw, expected) => {
      expect(StrictEnvResolver.from({ TEST_POSN: raw }).resolve('TEST_POSN', StrictEnvType.Number.Positive)).toBe(expected);
    });

    test('should reject zero with exclusiveMin message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_POSN: '0' }).resolve('TEST_POSN', StrictEnvType.Number.Positive),
        'TEST_POSN',
        {
          key: 'TEST_POSN',
          message: 'Env TEST_POSN: must be > 0, got 0',
          raw: '0',
          kind: 'invalid_number',
        },
      );
    });

    test('should reject negative with exclusiveMin message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_POSN: '-1' }).resolve('TEST_POSN', StrictEnvType.Number.Positive),
        'TEST_POSN',
        {
          key: 'TEST_POSN',
          message: 'Env TEST_POSN: must be > 0, got -1',
          raw: '-1',
          kind: 'invalid_number',
        },
      );
    });
  });

  describe('Number.Negative', () => {
    test.each([
      ['-0.1', -0.1],
      ['-1', -1],
      ['-3.14', -3.14],
    ] as const)('should accept negative number: %s → %s', (raw, expected) => {
      expect(StrictEnvResolver.from({ TEST_NEGN: raw }).resolve('TEST_NEGN', StrictEnvType.Number.Negative)).toBe(expected);
    });

    test('should reject zero with exclusiveMax message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NEGN: '0' }).resolve('TEST_NEGN', StrictEnvType.Number.Negative),
        'TEST_NEGN',
        {
          key: 'TEST_NEGN',
          message: 'Env TEST_NEGN: must be < 0, got 0',
          raw: '0',
          kind: 'invalid_number',
        },
      );
    });
  });

  describe('Number.NonNegative', () => {
    test.each([
      ['0', 0],
      ['0.5', 0.5],
      ['1', 1],
    ] as const)('should accept non-negative number: %s → %s', (raw, expected) => {
      expect(StrictEnvResolver.from({ TEST_NN: raw }).resolve('TEST_NN', StrictEnvType.Number.NonNegative)).toBe(expected);
    });

    test('should reject negative with min message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_NN: '-0.1' }).resolve('TEST_NN', StrictEnvType.Number.NonNegative),
        'TEST_NN',
        {
          key: 'TEST_NN',
          message: 'Env TEST_NN: must be >= 0, got -0.1',
          raw: '-0.1',
          kind: 'invalid_number',
        },
      );
    });
  });

  describe('Number.Port', () => {
    const minPort = 1;
    const maxPort = 65535;
    const aboveMaxPort = maxPort + 1;

    test.each([
      [String(minPort), minPort],
      ['80', 80],
      ['443', 443],
      [String(maxPort), maxPort],
      ['  3000  ', 3000],
    ] as const)('should accept port: %s → %s', (raw, expected) => {
      expect(StrictEnvResolver.from({ TEST_PORT: raw }).resolve('TEST_PORT', StrictEnvType.Number.Port)).toBe(expected);
    });

    test('should reject zero with min message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_PORT: '0' }).resolve('TEST_PORT', StrictEnvType.Number.Port),
        'TEST_PORT',
        {
          key: 'TEST_PORT',
          message: `Env TEST_PORT: must be >= ${minPort}, got 0`,
          raw: '0',
          kind: 'invalid_number',
        },
      );
    });

    test('should reject value above max port', () => {
      const raw = String(aboveMaxPort);
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_PORT: raw }).resolve('TEST_PORT', StrictEnvType.Number.Port),
        'TEST_PORT',
        {
          key: 'TEST_PORT',
          message: `Env TEST_PORT: must be <= ${maxPort}, got ${aboveMaxPort}`,
          raw,
          kind: 'invalid_number',
        },
      );
    });

    test('should reject float with integer message', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_PORT: '80.5' }).resolve('TEST_PORT', StrictEnvType.Number.Port),
        'TEST_PORT',
        {
          key: 'TEST_PORT',
          message: 'Env TEST_PORT: expected integer, got "80.5"',
          raw: '80.5',
          kind: 'invalid_number',
        },
      );
    });

    test('should return default when missing', () => {
      expect(StrictEnvResolver.from({}).resolve('TEST_PORT', StrictEnvType.Number.Port, { default: 3000 })).toBe(3000);
    });

    test('should keep a valid env value when the default violates the spec', () => {
      expect(StrictEnvResolver.from({ TEST_PORT: '3000' }).resolve('TEST_PORT', StrictEnvType.Number.Port, { default: 0 })).toBe(3000);
    });

    test.each([
      ['missing', undefined],
      ['empty string', ''],
      ['whitespace', '   '],
    ] as const)('should reject port default 0 when %s', (_label, envValue) => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_PORT: envValue }).resolve('TEST_PORT', StrictEnvType.Number.Port, { default: 0 }),
        'TEST_PORT',
        {
          key: 'TEST_PORT',
          message: 'Env TEST_PORT: must be >= 1, got 0',
          raw: '0',
          kind: 'invalid_number',
        },
      );
    });

    test('should reject port default above max when missing', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({}).resolve('TEST_PORT', StrictEnvType.Number.Port, { default: 99999 }),
        'TEST_PORT',
        {
          key: 'TEST_PORT',
          message: 'Env TEST_PORT: must be <= 65535, got 99999',
          raw: '99999',
          kind: 'invalid_number',
        },
      );
    });
  });

  describe('boolean', () => {
    test.each(['1', 'true', 'TRUE', 'yes', 'on'])('should parse %s as true', (val) => {
      expect(StrictEnvResolver.from({ TEST_BOOL: val }).resolve('TEST_BOOL', StrictEnvType.Boolean)).toBe(true);
    });

    test.each(['  true  ', ' 1 ', ' YES '])('should parse trimmed %s as true', (val) => {
      expect(StrictEnvResolver.from({ TEST_BOOL: val }).resolve('TEST_BOOL', StrictEnvType.Boolean)).toBe(true);
    });

    test('should treat whitespace-only as missing', () => {
      expect(() => StrictEnvResolver.from({ TEST_BOOL: '   ' }).resolve('TEST_BOOL', StrictEnvType.Boolean)).toThrow(
        'Missing required environment variable: TEST_BOOL',
      );
    });

    test.each(['0', 'false', 'FALSE', 'False', 'no', 'NO', 'off', 'OFF'])('should parse %s as false', (val) => {
      expect(StrictEnvResolver.from({ TEST_BOOL: val }).resolve('TEST_BOOL', StrictEnvType.Boolean)).toBe(false);
    });

    test.each(['  false  ', ' 0 ', ' NO '])('should parse trimmed %s as false', (val) => {
      expect(StrictEnvResolver.from({ TEST_BOOL: val }).resolve('TEST_BOOL', StrictEnvType.Boolean)).toBe(false);
    });

    test.each(['enabled', 'truee', '2'])('should reject %s', (val) => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_BOOL: val }).resolve('TEST_BOOL', StrictEnvType.Boolean),
        'TEST_BOOL',
        {
          key: 'TEST_BOOL',
          message: `Env TEST_BOOL: must be one of [1, true, yes, on, 0, false, no, off], got "${val}"`,
          raw: val,
          kind: 'invalid_boolean',
        },
      );
    });

    test('should keep surrounding whitespace when trim is false', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_BOOL: ' true ' }).resolve('TEST_BOOL', StrictEnvType.Boolean, { trim: false }),
        'TEST_BOOL',
        {
          key: 'TEST_BOOL',
          message: 'Env TEST_BOOL: must be one of [1, true, yes, on, 0, false, no, off], got " true "',
          raw: ' true ',
          kind: 'invalid_boolean',
        },
      );
    });

    test('should reject unknown tokens after trim', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_BOOL: '  enabled  ' }).resolve('TEST_BOOL', StrictEnvType.Boolean),
        'TEST_BOOL',
        {
          key: 'TEST_BOOL',
          message: 'Env TEST_BOOL: must be one of [1, true, yes, on, 0, false, no, off], got "  enabled  "',
          raw: '  enabled  ',
          kind: 'invalid_boolean',
        },
      );
    });

    test('should use the flag vocabulary when vocabulary is omitted', () => {
      expect(StrictEnvResolver.from({ TEST_BOOL: 'yes' }).resolve('TEST_BOOL', { type: 'boolean' })).toBe(true);
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_BOOL: 'enabled' }).resolve('TEST_BOOL', { type: 'boolean' }),
        'TEST_BOOL',
        {
          key: 'TEST_BOOL',
          message: 'Env TEST_BOOL: must be one of [1, true, yes, on, 0, false, no, off], got "enabled"',
          raw: 'enabled',
          kind: 'invalid_boolean',
        },
      );
    });

    test('should return default when empty string', () => {
      expect(StrictEnvResolver.from({ TEST_BOOL: '' }).resolve('TEST_BOOL', StrictEnvType.Boolean, { default: true })).toBe(true);
    });

    test('should return default when missing', () => {
      expect(StrictEnvResolver.from({}).resolve('TEST_BOOL', StrictEnvType.Boolean, { default: true })).toBe(true);
    });

    test('should throw when missing and no default', () => {
      expect(() => StrictEnvResolver.from({}).resolve('TEST_BOOL', StrictEnvType.Boolean)).toThrow(
        'Missing required environment variable: TEST_BOOL',
      );
    });
  });

  describe('Boolean.Literal', () => {
    test.each(['true', 'TRUE', 'True', 'false', 'FALSE', 'False'])('should parse %s', (val) => {
      expect(StrictEnvResolver.from({ TEST_BOOL: val }).resolve('TEST_BOOL', StrictEnvType.Boolean.Literal)).toBe(val.toLowerCase() === 'true');
    });

    test.each(['  true  ', '  FALSE  '])('should parse trimmed %s', (val) => {
      expect(
        StrictEnvResolver.from({ TEST_BOOL: val }).resolve('TEST_BOOL', StrictEnvType.Boolean.Literal),
      ).toBe(val.trim().toLowerCase() === 'true');
    });

    test.each(['1', '0', 'yes', 'no', 'on', 'off', 'enabled'])('should reject %s', (val) => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_BOOL: val }).resolve('TEST_BOOL', StrictEnvType.Boolean.Literal),
        'TEST_BOOL',
        {
          key: 'TEST_BOOL',
          message: `Env TEST_BOOL: must be one of [true, false], got "${val}"`,
          raw: val,
          kind: 'invalid_boolean',
        },
      );
    });
  });

  describe('enum', () => {
    const choices = ['a', 'b', 'c'] as const;

    test('should return value when in choices', () => {
      expect(StrictEnvResolver.from({ TEST_ENUM: 'b' }).resolve('TEST_ENUM', StrictEnvType.Enum(choices))).toBe('b');
    });

    test('should return trimmed value when surrounded by whitespace', () => {
      expect(StrictEnvResolver.from({ TEST_ENUM: '  b  ' }).resolve('TEST_ENUM', StrictEnvType.Enum(choices))).toBe('b');
    });

    test('should return default when missing', () => {
      expect(StrictEnvResolver.from({}).resolve('TEST_ENUM', StrictEnvType.Enum(choices), { default: 'a' })).toBe('a');
    });

    test('should reject default outside choices when missing', () => {
      const looseChoices: readonly string[] = ['a', 'b', 'c'];
      expectResolveValidationError(
        () => StrictEnvResolver.from({}).resolve('TEST_ENUM', StrictEnvType.Enum(looseChoices), { default: 'x' }),
        'TEST_ENUM',
        {
          key: 'TEST_ENUM',
          message: 'Env TEST_ENUM: must be one of [a, b, c]',
          raw: 'x',
          kind: 'invalid_enum',
        },
      );
    });

    test('should reject untrimmed default that is not an exact choice', () => {
      const looseChoices: readonly string[] = ['a', 'b', 'c'];
      expectResolveValidationError(
        () => StrictEnvResolver.from({}).resolve('TEST_ENUM', StrictEnvType.Enum(looseChoices), { default: ' a ' }),
        'TEST_ENUM',
        {
          key: 'TEST_ENUM',
          message: 'Env TEST_ENUM: must be one of [a, b, c]',
          raw: ' a ',
          kind: 'invalid_enum',
        },
      );
    });

    test('should throw when value is not in choices', () => {
      expectResolveValidationError(
        () => StrictEnvResolver.from({ TEST_ENUM: 'x' }).resolve('TEST_ENUM', StrictEnvType.Enum(choices)),
        'TEST_ENUM',
        {
          key: 'TEST_ENUM',
          message: 'Env TEST_ENUM: must be one of [a, b, c]',
          raw: 'x',
          kind: 'invalid_enum',
        },
      );
    });

    test('should throw when missing and no default', () => {
      expect(() => StrictEnvResolver.from({}).resolve('TEST_ENUM', StrictEnvType.Enum(choices))).toThrow(
        'Missing required environment variable: TEST_ENUM',
      );
    });
  });
});

describe('StrictEnvResolver.resolves', () => {
  test('should return parsed values with defaults', () => {

    const envs = StrictEnvResolver.from({ TEST_PORT: '1234' }).resolves({
      TEST_PORT: StrictEnvType.Number.Port,
      TEST_DEBUG: [StrictEnvType.Boolean, { default: false }],
      TEST_MODE: [StrictEnvType.Enum(['read', 'write'] as const), { default: 'read' }],
    });

    expect(envs).toEqual({
      TEST_PORT: 1234,
      TEST_DEBUG: false,
      TEST_MODE: 'read',
    });

  });

  test('should use default for empty string', () => {
    const envs = StrictEnvResolver.from({ TEST_PORT: '' }).resolves({
      TEST_PORT: [StrictEnvType.Number, { default: 3000 }],
    });
    expect(envs).toEqual({ TEST_PORT: 3000 });
  });

  test('should collect invalid defaults and throw once', () => {

    try {
      StrictEnvResolver.from({}).resolves({
        TEST_PORT: [StrictEnvType.Number.Port, { default: 0 }],
        TEST_MODE: [StrictEnvType.Enum(['read', 'write'] as const), { default: 'nope' }],
      });
      throw new Error('Expected resolves to throw');
    } catch (e) {
      expect(e).toBeInstanceOf(StrictEnvValidationError);
      const ve = e as StrictEnvValidationError<'TEST_PORT' | 'TEST_MODE'>;
      expect(ve.errors).toEqual([
        {
          key: 'TEST_PORT',
          message: 'Env TEST_PORT: must be >= 1, got 0',
          raw: '0',
          kind: 'invalid_number',
        },
        {
          key: 'TEST_MODE',
          message: 'Env TEST_MODE: must be one of [read, write]',
          raw: 'nope',
          kind: 'invalid_enum',
        },
      ]);
      expect(ve.keys).toEqual(['TEST_PORT', 'TEST_MODE']);
    }
  });

  test('should collect invalid_number for non-numeric env value', () => {

    try {
      StrictEnvResolver.from({ TEST_PORT: 'not-a-number' }).resolves({ TEST_PORT: StrictEnvType.Number });
      throw new Error('Expected resolves to throw');
    } catch (e) {
      expect(e).toBeInstanceOf(StrictEnvValidationError);
      const ve = e as StrictEnvValidationError<'TEST_PORT'>;
      expect(ve.errors).toEqual([
        {
          key: 'TEST_PORT',
          message: 'Env TEST_PORT: expected number, got "not-a-number"',
          raw: 'not-a-number',
          kind: 'invalid_number',
        },
      ]);
      expect(ve.keys).toEqual(['TEST_PORT']);
    }

  });

  test('should collect multiple errors and throw once', () => {

    try {
      StrictEnvResolver.from({ TEST_MODE: 'bad' }).resolves({
        TEST_PORT: StrictEnvType.Number,
        TEST_MODE: StrictEnvType.Enum(['read', 'write'] as const),
      });
      throw new Error('Expected resolves to throw');
    } catch (e) {
      expect(e).toBeInstanceOf(StrictEnvValidationError);
      const ve = e as StrictEnvValidationError<'TEST_PORT' | 'TEST_MODE'>;
      expect(ve.errors).toHaveLength(2);
      expect(ve.keys).toEqual(['TEST_PORT', 'TEST_MODE']);
      expect(ve.errors).toEqual([
        {
          key: 'TEST_PORT',
          message: 'Missing required environment variable: TEST_PORT',
          raw: undefined,
          kind: 'missing',
        },
        {
          key: 'TEST_MODE',
          message: 'Env TEST_MODE: must be one of [read, write]',
          raw: 'bad',
          kind: 'invalid_enum',
        },
      ]);
    }

  });

  test('should collect missing, invalid_number, and invalid_enum together', () => {

    try {
      StrictEnvResolver.from({ TEST_WORKERS: 'not-a-number', TEST_MODE: 'invalid' }).resolves({
        TEST_PORT: StrictEnvType.Number,
        TEST_WORKERS: StrictEnvType.Number,
        TEST_MODE: StrictEnvType.Enum(['read', 'write'] as const),
      });
      throw new Error('Expected resolves to throw');
    } catch (e) {
      expect(e).toBeInstanceOf(StrictEnvValidationError);
      const ve = e as StrictEnvValidationError<'TEST_PORT' | 'TEST_WORKERS' | 'TEST_MODE'>;
      expect(ve.errors).toHaveLength(3);
      expect(ve.keys).toEqual(['TEST_PORT', 'TEST_WORKERS', 'TEST_MODE']);
      expect(ve.errors).toEqual([
        {
          key: 'TEST_PORT',
          message: 'Missing required environment variable: TEST_PORT',
          raw: undefined,
          kind: 'missing',
        },
        {
          key: 'TEST_WORKERS',
          message: 'Env TEST_WORKERS: expected number, got "not-a-number"',
          raw: 'not-a-number',
          kind: 'invalid_number',
        },
        {
          key: 'TEST_MODE',
          message: 'Env TEST_MODE: must be one of [read, write]',
          raw: 'invalid',
          kind: 'invalid_enum',
        },
      ]);
    }

  });

  test('should collect invalid_boolean together with other errors', () => {

    try {
      StrictEnvResolver.from({ TEST_DEBUG: 'truee' }).resolves({
        TEST_PORT: StrictEnvType.Number,
        TEST_DEBUG: StrictEnvType.Boolean,
      });
      throw new Error('Expected resolves to throw');
    } catch (e) {
      expect(e).toBeInstanceOf(StrictEnvValidationError);
      const ve = e as StrictEnvValidationError<'TEST_PORT' | 'TEST_DEBUG'>;
      expect(ve.errors).toHaveLength(2);
      expect(ve.keys).toEqual(['TEST_PORT', 'TEST_DEBUG']);
      expect(ve.errors).toEqual([
        {
          key: 'TEST_PORT',
          message: 'Missing required environment variable: TEST_PORT',
          raw: undefined,
          kind: 'missing',
        },
        {
          key: 'TEST_DEBUG',
          message: 'Env TEST_DEBUG: must be one of [1, true, yes, on, 0, false, no, off], got "truee"',
          raw: 'truee',
          kind: 'invalid_boolean',
        },
      ]);
    }

  });

  test('should parse Boolean.Literal values', () => {

    const envs = StrictEnvResolver.from({ TEST_ENABLED: 'false' }).resolves({
      TEST_ENABLED: StrictEnvType.Boolean.Literal,
    });

    expect(envs).toEqual({
      TEST_ENABLED: false,
    });

  });

  test('should parse boolean values', () => {

    const envs = StrictEnvResolver.from({ TEST_DEBUG: 'true', TEST_VERBOSE: '0' }).resolves({
      TEST_DEBUG: StrictEnvType.Boolean,
      TEST_VERBOSE: StrictEnvType.Boolean,
    });

    expect(envs).toEqual({
      TEST_DEBUG: true,
      TEST_VERBOSE: false,
    });

  });

  test('should rethrow errors that are not validation errors', () => {

    try {
      StrictEnvResolver.from({ TEST_NUM: '1' }).resolves({
        TEST_NUM: {
          type: 'number',
          get min(): number {
            throw new Error('constraint failed');
          },
        },
      });
      throw new Error('Expected resolves to throw');
    } catch (e) {
      expect(e).toBeInstanceOf(Error);
      expect(e).not.toBeInstanceOf(StrictEnvValidationError);
      expect((e as Error).message).toBe('constraint failed');
    }

  });

  test('should parse valid enum and string values', () => {

    const envs = StrictEnvResolver.from({ TEST_MODE: 'write', TEST_LABEL: 'my-app' }).resolves({
      TEST_MODE: StrictEnvType.Enum(['read', 'write'] as const),
      TEST_LABEL: StrictEnvType.String,
    });

    expect(envs).toEqual({
      TEST_MODE: 'write',
      TEST_LABEL: 'my-app',
    });

  });
});
