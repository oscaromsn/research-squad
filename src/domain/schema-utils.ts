import { Effect, Either, ParseResult, Schema } from "effect";
import { BamlParseError } from "./errors.js";

// ============================================================================
// CORE PARSING UTILITIES
// ============================================================================

/**
 * Parse unknown data with a schema, returning an Effect
 * Failures are typed errors in the error channel
 *
 * @example
 * ```ts
 * const parseUser = parseSchema(UserSchema);
 * const program = parseUser(unknownData).pipe(
 *   Effect.map(user => console.log(user.name))
 * );
 * ```
 */
export const parseSchema = <A, I, R>(schema: Schema.Schema<A, I, R>) => {
  return (input: unknown): Effect.Effect<A, ParseResult.ParseError, R> => {
    return Schema.decodeUnknown(schema)(input);
  };
};

/**
 * Parse unknown data with a schema, returning Either<ParseError, A>
 * Useful when you want to handle errors without Effect's error channel
 *
 * @example
 * ```ts
 * Effect.gen(function* () {
 *   const result = yield* parseSchemaSafe(UserSchema)(unknownData);
 *   if (Either.isLeft(result)) {
 *     console.error("Parse failed:", result.left);
 *     return defaultUser;
 *   }
 *   return result.right;
 * });
 * ```
 */
export const parseSchemaSafe = <A, I, R>(schema: Schema.Schema<A, I, R>) => {
  return (
    input: unknown
  ): Effect.Effect<Either.Either<A, ParseResult.ParseError>, never, R> => {
    return Schema.decodeUnknown(schema)(input).pipe(Effect.either);
  };
};

/**
 * Encode a value back to its encoded representation
 * Useful for serialization (e.g., preparing data for API responses)
 *
 * @example
 * ```ts
 * const program = Effect.gen(function* () {
 *   const user = new User({ id: UserId("123"), name: "Alice" });
 *   const encoded = yield* encodeSchema(UserSchema)(user);
 *   // encoded: { id: "123", name: "Alice" } (plain object)
 * });
 * ```
 */
export const encodeSchema = <A, I, R>(schema: Schema.Schema<A, I, R>) => {
  return (value: A): Effect.Effect<I, ParseResult.ParseError, R> => {
    return Schema.encode(schema)(value);
  };
};

// ============================================================================
// BAML-SPECIFIC PARSING UTILITIES
// ============================================================================

/**
 * Parse BAML function output with comprehensive error handling
 * Converts schema validation failures into BamlParseError (defects)
 *
 * This is for parsing trusted BAML outputs - validation failures indicate
 * a contract violation (bug), not a recoverable error.
 *
 * @example
 * ```ts
 * const program = Effect.gen(function* () {
 *   const rawOutput = yield* callBamlFunction("ExtractData", input);
 *   const parsed = yield* parseBamlOutput(
 *     "ExtractData",
 *     DataSchema,
 *     rawOutput
 *   );
 *   return parsed;
 * });
 * ```
 */
export const parseBamlOutput = <A, I, R>(
  functionName: string,
  schema: Schema.Schema<A, I, R>,
  rawOutput: unknown
): Effect.Effect<A, never, R> => {
  return Schema.decodeUnknown(schema)(rawOutput).pipe(
    Effect.catchAll((parseError) =>
      Effect.die(
        new BamlParseError({
          functionName,
          rawOutput,
          parseError,
        })
      )
    )
  );
};

/**
 * Validate data against a schema without parsing
 * Returns boolean indicating validity
 *
 * @example
 * ```ts
 * const program = Effect.gen(function* () {
 *   const isValid = yield* validateSchema(UserSchema)(userData);
 *   if (!isValid) {
 *     console.log("User data is invalid");
 *   }
 * });
 * ```
 */
export const validateSchema = <A, I, R>(schema: Schema.Schema<A, I, R>) => {
  return (input: unknown): Effect.Effect<boolean, never, R> => {
    return Schema.decodeUnknown(schema)(input).pipe(
      Effect.as(true),
      Effect.catchAll(() => Effect.succeed(false))
    );
  };
};

/**
 * Get validation errors as a list of human-readable strings
 * Useful for user-facing error messages
 *
 * @example
 * ```ts
 * const program = Effect.gen(function* () {
 *   const errors = yield* getValidationErrors(UserSchema)(invalidData);
 *   if (errors.length > 0) {
 *     console.error("Validation failed:", errors.join(", "));
 *   }
 * });
 * ```
 */
export const getValidationErrors = <A, I, R>(
  schema: Schema.Schema<A, I, R>
) => {
  return (input: unknown): Effect.Effect<ReadonlyArray<string>, never, R> => {
    return Schema.decodeUnknown(schema)(input).pipe(
      Effect.as([]),
      Effect.catchAll((error) => {
        const formatted = ParseResult.TreeFormatter.formatErrorSync(error);
        return Effect.succeed([formatted]);
      })
    );
  };
};

// ============================================================================
// ARRAY PARSING UTILITIES
// ============================================================================

/**
 * Parse an array of items with a schema, collecting all successes and failures
 * Returns { successes, failures } for partial success handling
 *
 * @example
 * ```ts
 * const program = Effect.gen(function* () {
 *   const items = [validUser1, invalidUser, validUser2];
 *   const result = yield* parseArrayPartial(UserSchema)(items);
 *   console.log(`Parsed ${result.successes.length} users`);
 *   console.log(`Failed to parse ${result.failures.length} items`);
 * });
 * ```
 */
export const parseArrayPartial = <A, I, R>(schema: Schema.Schema<A, I, R>) => {
  return (
    items: ReadonlyArray<unknown>
  ): Effect.Effect<
    {
      readonly successes: ReadonlyArray<A>;
      readonly failures: ReadonlyArray<{
        index: number;
        error: ParseResult.ParseError;
      }>;
    },
    never,
    R
  > => {
    return Effect.gen(function* () {
      const results = yield* Effect.all(
        items.map((item, index) =>
          Schema.decodeUnknown(schema)(item).pipe(
            Effect.either,
            Effect.map((either) => ({ index, either }))
          )
        ),
        { concurrency: "unbounded" }
      );

      const successes: A[] = [];
      const failures: Array<{ index: number; error: ParseResult.ParseError }> =
        [];

      for (const result of results) {
        if (Either.isRight(result.either)) {
          successes.push(result.either.right);
        } else {
          failures.push({ index: result.index, error: result.either.left });
        }
      }

      return { successes, failures };
    });
  };
};

/**
 * Parse an array of items, failing fast on first error
 *
 * @example
 * ```ts
 * const program = Effect.gen(function* () {
 *   const users = yield* parseArrayStrict(UserSchema)(userDataArray);
 *   // All users successfully parsed, or the effect failed
 * });
 * ```
 */
export const parseArrayStrict = <A, I, R>(schema: Schema.Schema<A, I, R>) => {
  return (
    items: ReadonlyArray<unknown>
  ): Effect.Effect<ReadonlyArray<A>, ParseResult.ParseError, R> => {
    return Effect.all(
      items.map((item) => Schema.decodeUnknown(schema)(item)),
      { concurrency: "unbounded" }
    );
  };
};

// ============================================================================
// CONDITIONAL PARSING UTILITIES
// ============================================================================

/**
 * Parse with a schema, providing a fallback value on failure
 *
 * @example
 * ```ts
 * const program = Effect.gen(function* () {
 *   const config = yield* parseWithDefault(ConfigSchema, defaultConfig)(rawConfig);
 *   // config is guaranteed to be valid
 * });
 * ```
 */
export const parseWithDefault = <A, I, R>(
  schema: Schema.Schema<A, I, R>,
  defaultValue: A
) => {
  return (input: unknown): Effect.Effect<A, never, R> => {
    return Schema.decodeUnknown(schema)(input).pipe(
      Effect.catchAll(() => Effect.succeed(defaultValue))
    );
  };
};

/**
 * Parse with a schema, running a fallback effect on failure
 *
 * @example
 * ```ts
 * const program = Effect.gen(function* () {
 *   const user = yield* parseOrElse(
 *     UserSchema,
 *     () => UserService.getDefaultUser()
 *   )(userData);
 * });
 * ```
 */
export const parseOrElse = <A, I, R, E2, R2>(
  schema: Schema.Schema<A, I, R>,
  fallback: (error: ParseResult.ParseError) => Effect.Effect<A, E2, R2>
) => {
  return (input: unknown): Effect.Effect<A, E2, R | R2> => {
    return Schema.decodeUnknown(schema)(input).pipe(Effect.catchAll(fallback));
  };
};

// ============================================================================
// TYPE UTILITIES
// ============================================================================

/**
 * Extract the success type from a Schema
 */
export type SchemaType<S extends Schema.Schema<any, any, any>> =
  Schema.Schema.Type<S>;

/**
 * Extract the encoded type from a Schema
 */
export type SchemaEncoded<S extends Schema.Schema<any, any, any>> =
  Schema.Schema.Encoded<S>;

/**
 * Extract the context type from a Schema
 */
export type SchemaContext<S extends Schema.Schema<any, any, any>> =
  Schema.Schema.Context<S>;
