import {
  type StrictEnvBooleanVocabulary,
  type StrictEnvNumberConstraints,
  type StrictEnvOptions,
  type StrictEnvSpec,
  type StrictEnvSpecToType,
} from './env-type';
import { StrictEnvValidationError } from './errors';

/**
 * Flag vocabulary tokens that parse as `true` (case-insensitive).
 * `1`, `true`, `yes`, and `on`.
 */
const BOOLEAN_FLAG_TRUE_TOKENS: readonly string[] = ['1', 'true', 'yes', 'on'];

/**
 * Flag vocabulary tokens that parse as `false` (case-insensitive).
 * `0`, `false`, `no`, and `off`. Tokens outside both flag sets are rejected.
 */
const BOOLEAN_FLAG_FALSE_TOKENS: readonly string[] = ['0', 'false', 'no', 'off'];

/** Literal vocabulary token that parses as `true`. */
const BOOLEAN_LITERAL_TRUE_TOKENS: readonly string[] = ['true'];

/** Literal vocabulary token that parses as `false`. */
const BOOLEAN_LITERAL_FALSE_TOKENS: readonly string[] = ['false'];

/** True and false tokens for one boolean vocabulary. */
type BooleanTokenSet = {
  trueTokens: readonly string[];
  falseTokens: readonly string[];
};

/**
 * Parses a string as a finite number for environment variables.
 *
 * @param raw - Normalized environment variable value (trimmed when `trim` is enabled).
 * @returns Parsed number, or `undefined` when the value is not a finite number.
 */
const parseNumber = (raw: string): number | undefined => {
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    return undefined;
  }
  return n;
};

/**
 * Token sets for a boolean vocabulary.
 * Omitted vocabulary uses the flag set so `{ type: 'boolean' }` stays valid.
 *
 * @param vocabulary - Token vocabulary from the boolean spec, if set.
 * @returns True and false tokens for that vocabulary.
 */
const booleanTokenSet = (vocabulary: StrictEnvBooleanVocabulary | undefined): BooleanTokenSet => {
  if (vocabulary === 'literal') {
    return {
      trueTokens: BOOLEAN_LITERAL_TRUE_TOKENS,
      falseTokens: BOOLEAN_LITERAL_FALSE_TOKENS,
    };
  }
  return {
    trueTokens: BOOLEAN_FLAG_TRUE_TOKENS,
    falseTokens: BOOLEAN_FLAG_FALSE_TOKENS,
  };
};

/**
 * Parses a normalized string as a boolean environment variable value.
 *
 * @param normalizedRaw - Normalized environment variable value (trimmed when `trim` is enabled).
 * @param vocabulary - Token vocabulary. Omitted values use the flag set.
 * @returns `true` or `false` when the token is in the vocabulary; `undefined` when it is not.
 */
const parseBooleanEnvValue = (
  normalizedRaw: string,
  vocabulary: StrictEnvBooleanVocabulary | undefined,
): boolean | undefined => {
  const token = normalizedRaw.toLowerCase();
  const { trueTokens, falseTokens } = booleanTokenSet(vocabulary);
  if (trueTokens.includes(token)) {
    return true;
  }
  if (falseTokens.includes(token)) {
    return false;
  }
  return undefined;
};

/** Whether leading and trailing whitespace is removed before validation. */
type EnvWhitespace = 'trim' | 'preserve';

/**
 * Default whitespace handling per spec type.
 * Parsed types trim by default; strings preserve the raw value unless opted in.
 *
 * @param spec - Environment variable spec.
 * @returns `preserve` for strings, `trim` for every other spec.
 */
const defaultTrimForSpec = (spec: StrictEnvSpec): EnvWhitespace => {
  if (spec.type === 'string') {
    return 'preserve';
  }
  return 'trim';
};

/**
 * Normalizes a raw environment variable value before validation.
 *
 * @param raw - Raw value from `process.env`, if present.
 * @param whitespace - `trim` removes leading and trailing whitespace. `preserve` keeps the raw value.
 * @returns Normalized value, or `undefined` when unset.
 */
const normalizeEnvRaw = (raw: string | undefined, whitespace: EnvWhitespace): string | undefined => {
  if (raw == null) {
    return undefined;
  }
  if (whitespace === 'preserve') {
    return raw;
  }
  return raw.trim();
};

/**
 * Validates a parsed number against optional {@link StrictEnvNumberConstraints}.
 *
 * @template K - Environment variable key type.
 * @param key - Environment variable name.
 * @param raw - Raw value from `process.env`, if present.
 * @param n - Parsed finite number.
 * @param constraints - Optional `min`, `max`, `exclusiveMin`, `exclusiveMax`, `integer`, and/or `decimal` constraints.
 * @throws {StrictEnvValidationError} When the number fails an integer, decimal, or range constraint.
 */
const validateNumberConstraints = <K extends string>(
  key: K,
  raw: string | undefined,
  n: number,
  constraints: StrictEnvNumberConstraints,
): void => {
  // Integer, then decimal, then range. Port `80.5` reports "expected integer".
  // PositiveDecimal `0` reports "expected decimal", not a range error.
  if (constraints.integer === true && !Number.isInteger(n)) {
    throw new StrictEnvValidationError([{
      key,
      message: `Env ${key}: expected integer, got "${raw}"`,
      raw,
      kind: 'invalid_number',
    }]);
  }

  if (constraints.decimal === true && Number.isInteger(n)) {
    throw new StrictEnvValidationError([{
      key,
      message: `Env ${key}: expected decimal, got "${raw}"`,
      raw,
      kind: 'invalid_number',
    }]);
  }

  if (constraints.min !== undefined && n < constraints.min) {
    throw new StrictEnvValidationError([{
      key,
      message: `Env ${key}: must be >= ${constraints.min}, got ${n}`,
      raw,
      kind: 'invalid_number',
    }]);
  }

  if (constraints.exclusiveMin !== undefined && n <= constraints.exclusiveMin) {
    throw new StrictEnvValidationError([{
      key,
      message: `Env ${key}: must be > ${constraints.exclusiveMin}, got ${n}`,
      raw,
      kind: 'invalid_number',
    }]);
  }

  if (constraints.max !== undefined && n > constraints.max) {
    throw new StrictEnvValidationError([{
      key,
      message: `Env ${key}: must be <= ${constraints.max}, got ${n}`,
      raw,
      kind: 'invalid_number',
    }]);
  }

  if (constraints.exclusiveMax !== undefined && n >= constraints.exclusiveMax) {
    throw new StrictEnvValidationError([{
      key,
      message: `Env ${key}: must be < ${constraints.exclusiveMax}, got ${n}`,
      raw,
      kind: 'invalid_number',
    }]);
  }
};

/** Options accepted by `parseEnvValue` (subset of {@link StrictEnvOptions}). */
type ParseEnvValueOptions<S extends StrictEnvSpec> = Pick<StrictEnvOptions<S>, 'trim'>;

/**
 * Maps the public `trim` option onto {@link EnvWhitespace}.
 * An omitted `trim` uses {@link defaultTrimForSpec}.
 *
 * @param spec - Environment variable spec.
 * @param options - Optional trim override from {@link StrictEnvOptions}.
 * @returns Whitespace mode for normalization.
 */
const whitespaceForOptions = <S extends StrictEnvSpec>(
  spec: S,
  options?: ParseEnvValueOptions<S>,
): EnvWhitespace => {
  if (options?.trim === true) {
    return 'trim';
  }
  if (options?.trim === false) {
    return 'preserve';
  }
  return defaultTrimForSpec(spec);
};

/**
 * Parses a normalized string as a finite number and applies number constraints.
 *
 * Shared by environment values and defaults so both use `parseNumber` and
 * {@link validateNumberConstraints}.
 *
 * @template K - Environment variable key type.
 * @param key - Environment variable name.
 * @param raw - String shown in the error. The env value, or the default rendered with `String`.
 * @param normalized - String passed to `parseNumber`.
 * @param constraints - Optional integer, decimal, and range constraints.
 * @returns Parsed finite number.
 * @throws {StrictEnvValidationError} When the value is not a finite number or fails a constraint.
 */
const parseFiniteNumber = <K extends string>(
  key: K,
  raw: string | undefined,
  normalized: string,
  constraints: StrictEnvNumberConstraints,
): number => {
  const n = parseNumber(normalized);
  if (n === undefined) {
    throw new StrictEnvValidationError([{
      key,
      message: `Env ${key}: expected number, got "${raw}"`,
      raw,
      kind: 'invalid_number',
    }]);
  }
  validateNumberConstraints(key, raw, n, constraints);
  return n;
};

/**
 * Requires `normalized` to be one of `choices`.
 *
 * Comparison is exact. Callers trim environment strings before this runs.
 * Defaults are passed through unchanged.
 *
 * @template K - Environment variable key type.
 * @param key - Environment variable name.
 * @param raw - String shown in the error.
 * @param normalized - Value compared to `choices`.
 * @param choices - Allowed enum values.
 * @returns `normalized` when it is a choice.
 * @throws {StrictEnvValidationError} When `normalized` is not in `choices`.
 */
const parseEnumValue = <K extends string>(
  key: K,
  raw: string | undefined,
  normalized: string,
  choices: readonly string[],
): string => {
  if (!choices.includes(normalized)) {
    throw new StrictEnvValidationError([{
      key,
      message: `Env ${key}: must be one of [${choices.join(', ')}]`,
      raw,
      kind: 'invalid_enum',
    }]);
  }
  return normalized;
};

/**
 * Checks a default against the spec.
 *
 * String and boolean defaults have no further constraints, so they are returned as-is.
 * Number defaults are rendered with `String` and parsed again, so non-finite values,
 * integer, decimal, and range rules match environment strings.
 * Enum defaults are compared exactly and are not trimmed. A default is already a typed value.
 *
 * @template K - Environment variable key type.
 * @template S - Environment variable spec type.
 * @param key - Environment variable name.
 * @param spec - Type spec for the value.
 * @param defaultValue - Fallback supplied by the caller.
 * @returns Default when it satisfies the spec.
 * @throws {StrictEnvValidationError} When the default violates the spec.
 */
const parseDefaultValue = <K extends string, S extends StrictEnvSpec>(
  key: K,
  spec: S,
  defaultValue: StrictEnvSpecToType<S>,
): StrictEnvSpecToType<S> => {
  switch (spec.type) {
    case 'number': {
      const rendered = String(defaultValue);
      return parseFiniteNumber(key, rendered, rendered, spec) as StrictEnvSpecToType<S>;
    }
    case 'enum': {
      const choice = String(defaultValue);
      return parseEnumValue(key, choice, choice, spec.choices) as StrictEnvSpecToType<S>;
    }
    default:
      return defaultValue;
  }
};

/**
 * Parses a single environment variable according to the given spec.
 *
 * Central validation helper shared by `resolve` and `resolves`.
 * Throws a single-entry {@link StrictEnvValidationError} so `resolve` can propagate it
 * and `resolves` can collect one error per key.
 *
 * Missing or empty (`""`) values use `defaultValue` when provided. When `trim` is enabled,
 * whitespace-only values are treated as empty. A default is checked with the same spec rules
 * as a present value. Number defaults are rendered with `String` and parsed again.
 * Enum defaults must match `choices` exactly and are not trimmed.
 * Number specs delegate to `parseNumber`, then optional `min` / `max` / `exclusiveMin` /
 * `exclusiveMax` / `integer` / `decimal` constraints (see {@link StrictEnvNumberConstraints}).
 * Boolean specs accept a closed, case-insensitive token set after normalization.
 * `vocabulary: 'flag'` (the default, including when omitted) accepts
 * `1`/`true`/`yes`/`on` as `true` and `0`/`false`/`no`/`off` as `false`.
 * `vocabulary: 'literal'` accepts only `true` and `false`.
 * Any other non-empty value fails with `kind: 'invalid_boolean'`.
 * Enum specs require an exact match in `choices` (after normalization).
 *
 * @template K - Environment variable key type.
 * @template S - Environment variable spec type.
 * @param key - Environment variable name.
 * @param spec - Type spec for the value.
 * @param raw - Raw value from `process.env`, if present.
 * @param defaultValue - Fallback from {@link StrictEnvOptions.default} when `raw` is missing or empty.
 *   Number and enum defaults are validated against the spec.
 * @param options - Optional trim override (`trim` defaults per spec type).
 * @returns Parsed value.
 * @throws {StrictEnvValidationError} When the variable is missing, empty without a default,
 *   whitespace-only without a default (when trimming), invalid for the spec, or the default
 *   violates the spec.
 */
export const parseEnvValue = <K extends string, S extends StrictEnvSpec>(
  key: K,
  spec: S,
  raw: string | undefined,
  defaultValue: StrictEnvSpecToType<S> | undefined,
  options?: ParseEnvValueOptions<S>,
): StrictEnvSpecToType<S> => {
  const normalizedRaw = normalizeEnvRaw(raw, whitespaceForOptions(spec, options));

  if (normalizedRaw == null || normalizedRaw === '') {
    if (defaultValue !== undefined) {
      return parseDefaultValue(key, spec, defaultValue);
    }
    throw new StrictEnvValidationError([{
      key,
      message: `Missing required environment variable: ${key}`,
      raw,
      kind: 'missing',
    }]);
  }

  switch (spec.type) {
    case 'number':
      return parseFiniteNumber(key, raw, normalizedRaw, spec) as StrictEnvSpecToType<S>;
    case 'boolean': {
      const parsed = parseBooleanEnvValue(normalizedRaw, spec.vocabulary);
      if (parsed === undefined) {
        const { trueTokens, falseTokens } = booleanTokenSet(spec.vocabulary);
        const choices = [...trueTokens, ...falseTokens].join(', ');
        throw new StrictEnvValidationError([{
          key,
          message: `Env ${key}: must be one of [${choices}], got "${raw}"`,
          raw,
          kind: 'invalid_boolean',
        }]);
      }
      return parsed as StrictEnvSpecToType<S>;
    }
    case 'enum':
      return parseEnumValue(key, raw, normalizedRaw, spec.choices) as StrictEnvSpecToType<S>;
    default:
      return normalizedRaw as StrictEnvSpecToType<S>;
  }
};
