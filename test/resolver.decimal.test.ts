import {
  StrictEnvResolver,
  StrictEnvValidationError,
  StrictEnvType,
  type StrictEnvValidationEntry,
} from '../src';

const setEnv = (key: string, value: string): void => {
  process.env[key] = value;
};

const unsetEnv = (key: string): void => {
  delete process.env[key];
};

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

describe('Number.Decimal', () => {
  test.each([
    ['1.5', 1.5],
    ['-0.5', -0.5],
    ['1e-1', 0.1],
    ['  1.5  ', 1.5],
  ] as const)('should accept non-integer: %s → %s', (raw, expected) => {
    setEnv('TEST_DEC', raw);
    expect(StrictEnvResolver.resolve('TEST_DEC', StrictEnvType.Number.Decimal)).toBe(expected);
    unsetEnv('TEST_DEC');
  });

  test.each(['1', '0', '-2', '1.0'])('should reject integer: %s', (raw) => {
    setEnv('TEST_DEC', raw);
    expectResolveValidationError(
      () => StrictEnvResolver.resolve('TEST_DEC', StrictEnvType.Number.Decimal),
      'TEST_DEC',
      {
        key: 'TEST_DEC',
        message: `Env TEST_DEC: expected decimal, got "${raw}"`,
        raw,
        kind: 'invalid_number',
      },
    );
    unsetEnv('TEST_DEC');
  });

  test('should accept a non-integer from the constraint factory', () => {
    setEnv('TEST_DEC', '1.5');
    expect(StrictEnvResolver.resolve('TEST_DEC', StrictEnvType.Number({ decimal: true }))).toBe(1.5);
    unsetEnv('TEST_DEC');
  });

  test('should reject an integer from the constraint factory', () => {
    setEnv('TEST_DEC', '2');
    expectResolveValidationError(
      () => StrictEnvResolver.resolve('TEST_DEC', StrictEnvType.Number({ decimal: true })),
      'TEST_DEC',
      {
        key: 'TEST_DEC',
        message: 'Env TEST_DEC: expected decimal, got "2"',
        raw: '2',
        kind: 'invalid_number',
      },
    );
    unsetEnv('TEST_DEC');
  });

  test('should return a non-integer default when missing', () => {
    unsetEnv('TEST_DEC');
    expect(StrictEnvResolver.resolve('TEST_DEC', StrictEnvType.Number.Decimal, { default: 1.5 })).toBe(1.5);
  });

  test('should reject an integer default when missing', () => {
    unsetEnv('TEST_DEC');
    expectResolveValidationError(
      () => StrictEnvResolver.resolve('TEST_DEC', StrictEnvType.Number.Decimal, { default: 1 }),
      'TEST_DEC',
      {
        key: 'TEST_DEC',
        message: 'Env TEST_DEC: expected decimal, got "1"',
        raw: '1',
        kind: 'invalid_number',
      },
    );
  });
});

describe('Number.PositiveDecimal', () => {
  test.each([
    ['0.5', 0.5],
    ['1.5', 1.5],
  ] as const)('should accept positive decimal: %s → %s', (raw, expected) => {
    setEnv('TEST_PDEC', raw);
    expect(StrictEnvResolver.resolve('TEST_PDEC', StrictEnvType.Number.PositiveDecimal)).toBe(expected);
    unsetEnv('TEST_PDEC');
  });

  test.each(['1', '1.0', '0'])('should reject integer with decimal message: %s', (raw) => {
    setEnv('TEST_PDEC', raw);
    expectResolveValidationError(
      () => StrictEnvResolver.resolve('TEST_PDEC', StrictEnvType.Number.PositiveDecimal),
      'TEST_PDEC',
      {
        key: 'TEST_PDEC',
        message: `Env TEST_PDEC: expected decimal, got "${raw}"`,
        raw,
        kind: 'invalid_number',
      },
    );
    unsetEnv('TEST_PDEC');
  });

  test('should reject a negative decimal with exclusiveMin message', () => {
    setEnv('TEST_PDEC', '-0.5');
    expectResolveValidationError(
      () => StrictEnvResolver.resolve('TEST_PDEC', StrictEnvType.Number.PositiveDecimal),
      'TEST_PDEC',
      {
        key: 'TEST_PDEC',
        message: 'Env TEST_PDEC: must be > 0, got -0.5',
        raw: '-0.5',
        kind: 'invalid_number',
      },
    );
    unsetEnv('TEST_PDEC');
  });

  test('should return default 0.5 when missing', () => {
    unsetEnv('TEST_PDEC');
    expect(StrictEnvResolver.resolve('TEST_PDEC', StrictEnvType.Number.PositiveDecimal, { default: 0.5 })).toBe(0.5);
  });

  test('should reject integer default 1 when missing', () => {
    unsetEnv('TEST_PDEC');
    expectResolveValidationError(
      () => StrictEnvResolver.resolve('TEST_PDEC', StrictEnvType.Number.PositiveDecimal, { default: 1 }),
      'TEST_PDEC',
      {
        key: 'TEST_PDEC',
        message: 'Env TEST_PDEC: expected decimal, got "1"',
        raw: '1',
        kind: 'invalid_number',
      },
    );
  });

  test('should reject negative default when missing', () => {
    unsetEnv('TEST_PDEC');
    expectResolveValidationError(
      () => StrictEnvResolver.resolve('TEST_PDEC', StrictEnvType.Number.PositiveDecimal, { default: -0.5 }),
      'TEST_PDEC',
      {
        key: 'TEST_PDEC',
        message: 'Env TEST_PDEC: must be > 0, got -0.5',
        raw: '-0.5',
        kind: 'invalid_number',
      },
    );
  });
});

describe('Number.NegativeDecimal', () => {
  test.each([
    ['-0.5', -0.5],
    ['-1.5', -1.5],
  ] as const)('should accept negative decimal: %s → %s', (raw, expected) => {
    setEnv('TEST_NDEC', raw);
    expect(StrictEnvResolver.resolve('TEST_NDEC', StrictEnvType.Number.NegativeDecimal)).toBe(expected);
    unsetEnv('TEST_NDEC');
  });

  test.each(['-1', '0'])('should reject integer with decimal message: %s', (raw) => {
    setEnv('TEST_NDEC', raw);
    expectResolveValidationError(
      () => StrictEnvResolver.resolve('TEST_NDEC', StrictEnvType.Number.NegativeDecimal),
      'TEST_NDEC',
      {
        key: 'TEST_NDEC',
        message: `Env TEST_NDEC: expected decimal, got "${raw}"`,
        raw,
        kind: 'invalid_number',
      },
    );
    unsetEnv('TEST_NDEC');
  });

  test('should reject a positive decimal with exclusiveMax message', () => {
    setEnv('TEST_NDEC', '0.5');
    expectResolveValidationError(
      () => StrictEnvResolver.resolve('TEST_NDEC', StrictEnvType.Number.NegativeDecimal),
      'TEST_NDEC',
      {
        key: 'TEST_NDEC',
        message: 'Env TEST_NDEC: must be < 0, got 0.5',
        raw: '0.5',
        kind: 'invalid_number',
      },
    );
    unsetEnv('TEST_NDEC');
  });
});

describe('Number.NonNegativeDecimal', () => {
  test.each([
    ['0.5', 0.5],
    ['1.5', 1.5],
  ] as const)('should accept non-negative decimal: %s → %s', (raw, expected) => {
    setEnv('TEST_NNDEC', raw);
    expect(StrictEnvResolver.resolve('TEST_NNDEC', StrictEnvType.Number.NonNegativeDecimal)).toBe(expected);
    unsetEnv('TEST_NNDEC');
  });

  test.each(['0', '1'])('should reject integer with decimal message: %s', (raw) => {
    setEnv('TEST_NNDEC', raw);
    expectResolveValidationError(
      () => StrictEnvResolver.resolve('TEST_NNDEC', StrictEnvType.Number.NonNegativeDecimal),
      'TEST_NNDEC',
      {
        key: 'TEST_NNDEC',
        message: `Env TEST_NNDEC: expected decimal, got "${raw}"`,
        raw,
        kind: 'invalid_number',
      },
    );
    unsetEnv('TEST_NNDEC');
  });

  test('should reject a negative decimal with min message', () => {
    setEnv('TEST_NNDEC', '-0.1');
    expectResolveValidationError(
      () => StrictEnvResolver.resolve('TEST_NNDEC', StrictEnvType.Number.NonNegativeDecimal),
      'TEST_NNDEC',
      {
        key: 'TEST_NNDEC',
        message: 'Env TEST_NNDEC: must be >= 0, got -0.1',
        raw: '-0.1',
        kind: 'invalid_number',
      },
    );
    unsetEnv('TEST_NNDEC');
  });
});
