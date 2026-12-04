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

describe('Number.Decimal', () => {
  test.each([
    ['1.5', 1.5],
    ['-0.5', -0.5],
    ['1e-1', 0.1],
    ['  1.5  ', 1.5],
  ] as const)('should accept non-integer: %s → %s', (raw, expected) => {
    expect(StrictEnvResolver.from({ TEST_DEC: raw }).resolve('TEST_DEC', StrictEnvType.Number.Decimal)).toBe(expected);
  });

  test.each(['1', '0', '-2', '1.0'])('should reject integer: %s', (raw) => {
    expectResolveValidationError(
      () => StrictEnvResolver.from({ TEST_DEC: raw }).resolve('TEST_DEC', StrictEnvType.Number.Decimal),
      'TEST_DEC',
      {
        key: 'TEST_DEC',
        message: `Env TEST_DEC: expected decimal, got "${raw}"`,
        raw,
        kind: 'invalid_number',
      },
    );
  });

  test('should accept a non-integer from the constraint factory', () => {
    expect(StrictEnvResolver.from({ TEST_DEC: '1.5' }).resolve('TEST_DEC', StrictEnvType.Number({ decimal: true }))).toBe(1.5);
  });

  test('should reject an integer from the constraint factory', () => {
    expectResolveValidationError(
      () => StrictEnvResolver.from({ TEST_DEC: '2' }).resolve('TEST_DEC', StrictEnvType.Number({ decimal: true })),
      'TEST_DEC',
      {
        key: 'TEST_DEC',
        message: 'Env TEST_DEC: expected decimal, got "2"',
        raw: '2',
        kind: 'invalid_number',
      },
    );
  });

  test('should return a non-integer default when missing', () => {
    expect(StrictEnvResolver.from({}).resolve('TEST_DEC', StrictEnvType.Number.Decimal, { default: 1.5 })).toBe(1.5);
  });

  test('should reject an integer default when missing', () => {
    expectResolveValidationError(
      () => StrictEnvResolver.from({}).resolve('TEST_DEC', StrictEnvType.Number.Decimal, { default: 1 }),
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
    expect(StrictEnvResolver.from({ TEST_PDEC: raw }).resolve('TEST_PDEC', StrictEnvType.Number.PositiveDecimal)).toBe(expected);
  });

  test.each(['1', '1.0', '0'])('should reject integer with decimal message: %s', (raw) => {
    expectResolveValidationError(
      () => StrictEnvResolver.from({ TEST_PDEC: raw }).resolve('TEST_PDEC', StrictEnvType.Number.PositiveDecimal),
      'TEST_PDEC',
      {
        key: 'TEST_PDEC',
        message: `Env TEST_PDEC: expected decimal, got "${raw}"`,
        raw,
        kind: 'invalid_number',
      },
    );
  });

  test('should reject a negative decimal with exclusiveMin message', () => {
    expectResolveValidationError(
      () => StrictEnvResolver.from({ TEST_PDEC: '-0.5' }).resolve('TEST_PDEC', StrictEnvType.Number.PositiveDecimal),
      'TEST_PDEC',
      {
        key: 'TEST_PDEC',
        message: 'Env TEST_PDEC: must be > 0, got -0.5',
        raw: '-0.5',
        kind: 'invalid_number',
      },
    );
  });

  test('should return default 0.5 when missing', () => {
    expect(StrictEnvResolver.from({}).resolve('TEST_PDEC', StrictEnvType.Number.PositiveDecimal, { default: 0.5 })).toBe(0.5);
  });

  test('should reject integer default 1 when missing', () => {
    expectResolveValidationError(
      () => StrictEnvResolver.from({}).resolve('TEST_PDEC', StrictEnvType.Number.PositiveDecimal, { default: 1 }),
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
    expectResolveValidationError(
      () => StrictEnvResolver.from({}).resolve('TEST_PDEC', StrictEnvType.Number.PositiveDecimal, { default: -0.5 }),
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
    expect(StrictEnvResolver.from({ TEST_NDEC: raw }).resolve('TEST_NDEC', StrictEnvType.Number.NegativeDecimal)).toBe(expected);
  });

  test.each(['-1', '0'])('should reject integer with decimal message: %s', (raw) => {
    expectResolveValidationError(
      () => StrictEnvResolver.from({ TEST_NDEC: raw }).resolve('TEST_NDEC', StrictEnvType.Number.NegativeDecimal),
      'TEST_NDEC',
      {
        key: 'TEST_NDEC',
        message: `Env TEST_NDEC: expected decimal, got "${raw}"`,
        raw,
        kind: 'invalid_number',
      },
    );
  });

  test('should reject a positive decimal with exclusiveMax message', () => {
    expectResolveValidationError(
      () => StrictEnvResolver.from({ TEST_NDEC: '0.5' }).resolve('TEST_NDEC', StrictEnvType.Number.NegativeDecimal),
      'TEST_NDEC',
      {
        key: 'TEST_NDEC',
        message: 'Env TEST_NDEC: must be < 0, got 0.5',
        raw: '0.5',
        kind: 'invalid_number',
      },
    );
  });
});

describe('Number.NonNegativeDecimal', () => {
  test.each([
    ['0.5', 0.5],
    ['1.5', 1.5],
  ] as const)('should accept non-negative decimal: %s → %s', (raw, expected) => {
    expect(StrictEnvResolver.from({ TEST_NNDEC: raw }).resolve('TEST_NNDEC', StrictEnvType.Number.NonNegativeDecimal)).toBe(expected);
  });

  test.each(['0', '1'])('should reject integer with decimal message: %s', (raw) => {
    expectResolveValidationError(
      () => StrictEnvResolver.from({ TEST_NNDEC: raw }).resolve('TEST_NNDEC', StrictEnvType.Number.NonNegativeDecimal),
      'TEST_NNDEC',
      {
        key: 'TEST_NNDEC',
        message: `Env TEST_NNDEC: expected decimal, got "${raw}"`,
        raw,
        kind: 'invalid_number',
      },
    );
  });

  test('should reject a negative decimal with min message', () => {
    expectResolveValidationError(
      () => StrictEnvResolver.from({ TEST_NNDEC: '-0.1' }).resolve('TEST_NNDEC', StrictEnvType.Number.NonNegativeDecimal),
      'TEST_NNDEC',
      {
        key: 'TEST_NNDEC',
        message: 'Env TEST_NNDEC: must be >= 0, got -0.1',
        raw: '-0.1',
        kind: 'invalid_number',
      },
    );
  });
});
