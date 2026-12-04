import {
  StrictEnvResolver,
  StrictEnvValidationError,
  StrictEnvType,
} from '../src';

describe('StrictEnvResolver.from', () => {
  const key = 'TEST_FROM_PORT';

  afterEach(() => {
    delete process.env[key];
  });

  test('should read process.env when from is called with no argument', () => {
    process.env[key] = '3000';
    try {
      expect(StrictEnvResolver.from().resolve(key, StrictEnvType.Number.Port)).toBe(3000);
    } finally {
      delete process.env[key];
    }
  });

  test('should read process.env from resolve', () => {
    process.env[key] = '8080';
    try {
      expect(StrictEnvResolver.resolve(key, StrictEnvType.Number.Port)).toBe(8080);
    } finally {
      delete process.env[key];
    }
  });

  test('should read process.env from resolves', () => {
    process.env[key] = '80';
    try {
      expect(StrictEnvResolver.resolves({
        TEST_FROM_PORT: StrictEnvType.Number.Port,
      })).toEqual({ TEST_FROM_PORT: 80 });
    } finally {
      delete process.env[key];
    }
  });

  test('should read the provided record instead of process.env', () => {
    process.env[key] = '1';
    try {
      expect(StrictEnvResolver.from({ [key]: '443' }).resolve(key, StrictEnvType.Number.Port)).toBe(443);
      expect(StrictEnvResolver.from({ [key]: '443' }).resolves({
        TEST_FROM_PORT: StrictEnvType.Number.Port,
      })).toEqual({ TEST_FROM_PORT: 443 });
    } finally {
      delete process.env[key];
    }
  });

  test('should treat a missing record key as unset', () => {
    expect(() => StrictEnvResolver.from({}).resolve(key, StrictEnvType.String)).toThrow(StrictEnvValidationError);
  });

  test('should treat an undefined record value as unset', () => {
    expect(StrictEnvResolver.from({ [key]: undefined }).resolve(key, StrictEnvType.String, { default: 'fallback' })).toBe('fallback');
  });

  test('should not write process.env when the record value is invalid', () => {
    expect(() => StrictEnvResolver.from({ [key]: 'nope' }).resolve(key, StrictEnvType.Number.Port)).toThrow(
      StrictEnvValidationError,
    );
    expect(process.env[key]).toBeUndefined();
  });
});
