import {
  StrictEnvType,
  type StrictEnvOptions,
  type StrictEnvSpec,
  type StrictEnvSpecToType,
  type StrictEnvTypeNumber,
  type StrictEnvTypeString,
} from './core/env-type';
import { StrictEnvValidationError, type StrictEnvValidationEntry } from './core/errors';
import { parseEnvValue } from './core/parse';

export type {
  StrictEnvBooleanVocabulary,
  StrictEnvNumberConstraints,
  StrictEnvOptions,
  StrictEnvSpec,
  StrictEnvSpecToType,
  StrictEnvTypeBoolean,
  StrictEnvTypeEnum,
  StrictEnvTypeNumber,
  StrictEnvTypeString,
} from './core/env-type';

export { StrictEnvType } from './core/env-type';

/**
 * Schema entry for a single env var.
 *
 * Either a spec alone, or a `[spec, options]` tuple to attach {@link StrictEnvOptions}
 * (for example `default` and/or `trim`).
 */
export type StrictEnvSchemaEntry<S extends StrictEnvSpec = StrictEnvSpec> = S | readonly [S, StrictEnvOptions<S>];

/**
 * Schema object used by `resolves()`.
 *
 * Keys are env var names; values are specs or `[spec, options]` tuples.
 */
export type StrictEnvSchema = Record<string, StrictEnvSchemaEntry>;

/**
 * Extracts the spec type from a schema entry or `[spec, options]` tuple.
 *
 * @template E - Schema entry type.
 */
type StrictEnvSchemaEntryToSpec<E> = E extends readonly [infer S, unknown] ? S : E;

/**
 * Maps a schema object to the resulting parsed environment object type.
 *
 * @template TSchema - Schema object type passed to `resolves`.
 */
export type StrictEnvSchemaToType<TSchema extends StrictEnvSchema> = {
  [K in keyof TSchema]: StrictEnvSpecToType<StrictEnvSchemaEntryToSpec<TSchema[K]> & StrictEnvSpec>;
};

/**
 * Resolves a schema entry into its spec and optional per-key options.
 *
 * @param entry - Schema entry or `[spec, options]` tuple.
 * @returns Parsed spec and options for `resolves`.
 */
const resolveSchemaEntry = (
  entry: StrictEnvSchemaEntry,
): { spec: StrictEnvSpec; options: StrictEnvOptions<StrictEnvSpec> | undefined } => ({
  spec: (Array.isArray(entry) ? entry[0] : entry) as StrictEnvSpec,
  options: (Array.isArray(entry) ? entry[1] : undefined) as StrictEnvOptions<StrictEnvSpec> | undefined,
});

/**
 * Narrows a caught exception to {@link StrictEnvValidationError}.
 *
 * `catch` erases the key type parameter. Callers pass the schema key so collected
 * entries stay typed as that key. Runtime check is `instanceof` only.
 *
 * @template K - Environment variable key type.
 * @param error - Caught exception.
 * @returns Whether `error` is a validation error for `K`.
 */
const isSchemaValidationError = <K extends string>(
  error: unknown,
): error is StrictEnvValidationError<K> => error instanceof StrictEnvValidationError;

/** String environment record. A missing key or `undefined` value is unset. */
type EnvSource = Record<string, string | undefined>;

/**
 * Builds `resolve` and `resolves` bound to one environment record.
 * `from` and the `process.env` entry points share this so every caller uses the same parser.
 *
 * @param env - Environment record to read.
 * @returns `resolve` and `resolves` bound to `env`.
 */
const createResolver = (env: EnvSource) => {
  /**
   * Reads and parses one key from `env`.
   *
   * Delegates validation to `parseEnvValue`. Missing or empty (`""`) values use
   * `options.default` when it satisfies the spec. A missing value with no default,
   * and a default that violates the spec, throw `StrictEnvValidationError`.
   * Whitespace-only values are treated as missing when `trim` is enabled.
   * For `StrictEnvType.Number`, values are parsed as finite numbers (see {@link StrictEnvTypeNumber}).
   *
   * @template K - Environment variable key type.
   * @template S - Environment variable spec type.
   * @param key - Environment variable name (e.g. `"PORT"`, `"NODE_ENV"`).
   * @param spec - Type spec; defaults to `StrictEnvType.String` when omitted.
   * @param options - Optional `{ default, trim }`; see {@link StrictEnvOptions}.
   * @returns Parsed value with type inferred from `spec`.
   * @throws {StrictEnvValidationError} When the variable is missing, empty without a default,
   *   whitespace-only without a default (when trimming), invalid for the spec, or the default
   *   violates the spec.
   */
  const resolve = <K extends string, S extends StrictEnvSpec = StrictEnvTypeString>(
    key: K,
    spec: S = StrictEnvType.String as S,
    options?: StrictEnvOptions<S>,
  ): StrictEnvSpecToType<S> => parseEnvValue(key, spec, env[key], options?.default, options);

  /**
   * Reads and parses every key in `schema` from `env`.
   *
   * Always evaluates every key. Each entry is validated via `parseEnvValue`;
   * validation errors are collected and thrown once in a single `StrictEnvValidationError`.
   * Number specs use the same finite-number rules as `resolve`.
   *
   * @template TSchema - Schema object type.
   * @param schema - Map of environment variable names to specs or `[spec, options]` tuples
   *   (see {@link StrictEnvOptions} for per-key `default` / `trim`).
   * @returns Parsed environment object with types inferred from the schema.
   * @throws {StrictEnvValidationError} When one or more variables are missing, empty without a default,
   *   whitespace-only without a default (when trimming), invalid, or a default violates the spec.
   */
  const resolves = <TSchema extends StrictEnvSchema>(schema: TSchema): StrictEnvSchemaToType<TSchema> => {
    const envs: Partial<StrictEnvSchemaToType<TSchema>> = {};
    const errors: StrictEnvValidationEntry<Extract<keyof TSchema, string>>[] = [];

    for (const key of Object.keys(schema) as Array<Extract<keyof TSchema, string>>) {
      const { spec, options } = resolveSchemaEntry(schema[key]);

      // Evaluate every key. Validation failures are collected and thrown once after the loop.
      try {
        const value = parseEnvValue(key, spec, env[key], options?.default, options);
        envs[key] = value as StrictEnvSchemaToType<TSchema>[typeof key];
      } catch (error) {
        if (!isSchemaValidationError<Extract<keyof TSchema, string>>(error)) {
          throw error;
        }
        errors.push(...error.errors);
      }
    }

    if (errors.length > 0) {
      throw new StrictEnvValidationError(errors);
    }
    return envs as StrictEnvSchemaToType<TSchema>;
  };

  return { resolve, resolves };
};

/**
 * Binds `resolve` and `resolves` to an environment record.
 *
 * Pass a record to read that object. A missing key or a value of `undefined` is unset.
 * Call `from()` with no argument to read `process.env` at call time.
 * `StrictEnvResolver.resolve` and `StrictEnvResolver.resolves` use that same path.
 *
 * @param env - Environment record. Omit to read `process.env`.
 * @returns `resolve` and `resolves` bound to `env`.
 * @example
 * ```ts
 * const resolver = StrictEnvResolver.from({ PORT: '3000' });
 * const port = resolver.resolve('PORT', StrictEnvType.Number.Port);
 * ```
 */
const from = (env?: EnvSource) => createResolver(env ?? process.env);

/**
 * Reads and parses one `process.env` key.
 * Same as `StrictEnvResolver.from().resolve`.
 *
 * @template K - Environment variable key type.
 * @template S - Environment variable spec type.
 * @param key - Environment variable name (e.g. `"PORT"`, `"NODE_ENV"`).
 * @param spec - Type spec; defaults to `StrictEnvType.String` when omitted.
 * @param options - Optional `{ default, trim }`; see {@link StrictEnvOptions}.
 * @returns Parsed value with type inferred from `spec`.
 * @throws {StrictEnvValidationError} When the variable is missing, empty without a default,
 *   whitespace-only without a default (when trimming), invalid for the spec, or the default
 *   violates the spec.
 */
const resolve = <K extends string, S extends StrictEnvSpec = StrictEnvTypeString>(
  key: K,
  spec: S = StrictEnvType.String as S,
  options?: StrictEnvOptions<S>,
): StrictEnvSpecToType<S> => from().resolve(key, spec, options);

/**
 * Reads and parses every key in `schema` from `process.env`.
 * Same as `StrictEnvResolver.from().resolves`.
 *
 * @template TSchema - Schema object type.
 * @param schema - Map of environment variable names to specs or `[spec, options]` tuples
 *   (see {@link StrictEnvOptions} for per-key `default` / `trim`).
 * @returns Parsed environment object with types inferred from the schema.
 * @throws {StrictEnvValidationError} When one or more variables are missing, empty without a default,
 *   whitespace-only without a default (when trimming), invalid, or a default violates the spec.
 */
const resolves = <TSchema extends StrictEnvSchema>(schema: TSchema): StrictEnvSchemaToType<TSchema> => (
  from().resolves(schema)
);

/**
 * Type-safe environment variable resolver.
 * `from(env)` reads the given record. `from()` and `resolve` / `resolves` read `process.env`.
 *
 * @example
 * ```ts
 * const port = StrictEnvResolver.resolve('PORT', StrictEnvType.Number.Port);
 * const envs = StrictEnvResolver.resolves({
 *   PORT: StrictEnvType.Number.Port,
 *   DEBUG: [StrictEnvType.Boolean, { default: false }],
 * });
 * const fromFile = StrictEnvResolver.from({ PORT: '3000' });
 * ```
 */
export const StrictEnvResolver = {
  /** Binds `resolve` and `resolves` to an environment record. See {@link from}. */
  from,
  /** Reads and parses a single `process.env` variable. See {@link resolve}. */
  resolve,
  /** Reads and parses multiple `process.env` variables in one pass. See {@link resolves}. */
  resolves,
} as const;
