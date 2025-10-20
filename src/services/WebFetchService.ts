import { Effect } from "effect";
import { ToolRoutingError } from "../domain/errors.js";
import type { WebFetchInput } from "../domain/models/tool-inputs.js";

/**
 * WebFetchResult - Result of fetching webpage content
 */
export interface WebFetchResult {
  readonly content: string;
  readonly title: string;
  readonly url: string;
  readonly wordCount: number;
  readonly contentType: "article" | "documentation" | "general" | "unknown";
  readonly extractionQuality: "high" | "medium" | "low";
}

/**
 * WebFetchService - URL content fetching with timeout protection
 *
 * Provides safe webpage content retrieval with:
 * - Automatic timeout protection (30 seconds)
 * - Error recovery
 * - Content type detection
 * - Quality assessment
 *
 * @example
 * ```ts
 * Effect.gen(function* () {
 *   const webFetch = yield* WebFetchService;
 *   const result = yield* webFetch.fetch(
 *     new WebFetchInput({ url: "https://effect.website" })
 *   );
 *   yield* Effect.logInfo("Fetched content", { wordCount: result.wordCount });
 * });
 * ```
 */
export class WebFetchService extends Effect.Service<WebFetchService>()(
  "app/WebFetchService",
  {
    effect: Effect.succeed({
      /**
       * Fetch content from a URL
       *
       * @param input - Validated fetch input with URL and optional context
       * @returns Fetched webpage content with metadata
       *
       * @example
       * ```ts
       * const result = yield* webFetch.fetch(
       *   new WebFetchInput({
       *     url: "https://effect.website/docs",
       *     context: "Looking for Effect documentation"
       *   })
       * );
       * ```
       */
      fetch: (
        input: WebFetchInput
      ): Effect.Effect<WebFetchResult, ToolRoutingError> =>
        Effect.gen(function* () {
          yield* Effect.logInfo(`Fetching URL: ${input.url}`);

          // Fetch the webpage content
          const response = yield* Effect.tryPromise({
            try: async () => {
              const res = await fetch(input.url, {
                headers: {
                  "User-Agent":
                    "Mozilla/5.0 (compatible; ResearchBot/1.0; +https://research-squad.com/bot)",
                  Accept:
                    "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                },
              });

              if (!response.ok) {
                throw new Error(`HTTP ${res.status}: ${res.statusText}`);
              }

              return res;
            },
            catch: (error) =>
              new ToolRoutingError({
                toolName: "web_fetch",
                reason: "execution_failed",
                details: `Failed to fetch ${input.url}: ${String(error)}`,
              }),
          });

          // Extract text content
          const htmlContent = yield* Effect.tryPromise({
            try: async () => response.text(),
            catch: (error) =>
              new ToolRoutingError({
                toolName: "web_fetch",
                reason: "execution_failed",
                details: `Failed to read response body: ${String(error)}`,
              }),
          });

          // Process the content
          const processed = processHtmlContent(htmlContent, input.url);

          yield* Effect.logDebug(
            `Fetched ${processed.wordCount} words from ${input.url}`
          );

          return processed;
        }).pipe(
          Effect.withSpan("WebFetchService.fetch", {
            attributes: {
              url: input.url,
              hasContext: !!input.context,
            },
          }),
          // Add timeout protection (30 seconds)
          Effect.timeout("30 seconds"),
          // Convert timeout to tool error
          Effect.catchTag("TimeoutException", () =>
            Effect.fail(
              new ToolRoutingError({
                toolName: "web_fetch",
                reason: "execution_failed",
                details: `Request timed out after 30 seconds for ${input.url}`,
              })
            )
          )
        ),
    }),
  }
) {}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Process HTML content to extract useful information
 * In production, this would use a proper HTML parser like cheerio or jsdom
 */
function processHtmlContent(html: string, url: string): WebFetchResult {
  // Extract title from HTML
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch?.[1]?.trim() || "Untitled Document";

  // Strip HTML tags for simple text extraction
  // In production, use a proper HTML-to-text converter
  const textContent = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "") // Remove scripts
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "") // Remove styles
    .replace(/<[^>]+>/g, " ") // Remove HTML tags
    .replace(/\s+/g, " ") // Normalize whitespace
    .trim();

  // Calculate word count
  const wordCount = textContent.split(/\s+/).filter(Boolean).length;

  // Detect content type based on URL patterns
  const contentType = detectContentType(url, textContent);

  // Assess extraction quality
  const extractionQuality = assessQuality(wordCount, textContent);

  return {
    content: textContent.slice(0, 50000), // Limit to 50k chars
    title,
    url,
    wordCount,
    contentType,
    extractionQuality,
  };
}

/**
 * Detect content type based on URL and content patterns
 */
function detectContentType(
  url: string,
  content: string
): "article" | "documentation" | "general" | "unknown" {
  // Check URL patterns
  if (url.includes("/docs/") || url.includes("/documentation/")) {
    return "documentation";
  }

  if (
    url.includes("/blog/") ||
    url.includes("/article/") ||
    url.includes("/post/")
  ) {
    return "article";
  }

  // Check content patterns
  const hasCodeBlocks = content.includes("```") || content.includes("<code");
  const hasApiTerms =
    content.includes("API") ||
    content.includes("function") ||
    content.includes("method");

  if (hasCodeBlocks && hasApiTerms) {
    return "documentation";
  }

  // Check for article indicators
  const wordCount = content.split(/\s+/).length;
  if (wordCount > 300 && wordCount < 5000) {
    return "article";
  }

  return wordCount > 100 ? "general" : "unknown";
}

/**
 * Assess extraction quality based on content analysis
 */
function assessQuality(
  wordCount: number,
  content: string
): "high" | "medium" | "low" {
  // Very short content is low quality
  if (wordCount < 50) {
    return "low";
  }

  // Check for quality indicators
  const hasSentences = content.includes(".") && content.includes(" ");
  const hasParagraphs = content.length > 500;
  const notTooMuchNoise =
    (content.match(/[A-Z][a-z]+/g) || []).length > wordCount * 0.3;

  if (hasSentences && hasParagraphs && notTooMuchNoise) {
    return "high";
  }

  if (hasSentences && wordCount > 100) {
    return "medium";
  }

  return "low";
}
