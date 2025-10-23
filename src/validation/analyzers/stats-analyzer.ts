import type { ValidationResults } from "../../core/schemas/index.js";
import type { ParsedToolCall } from "../parsers/json-parser.effect.js";

type ValidationResult = ValidationResults.ValidationResult;

// ============================================================================
// STATISTICAL ANALYSIS TYPES
// ============================================================================

export interface FieldStatistics {
  fieldName: string;
  totalOccurrences: number;
  presentCount: number;
  missingCount: number;
  presenceRate: number; // percentage
  dataTypes: Record<string, number>; // type -> count
  uniqueValues: number;
  sampleValues: unknown[];
}

export interface StringFieldStatistics extends FieldStatistics {
  stringStats: {
    minLength: number;
    maxLength: number;
    avgLength: number;
    medianLength: number;
    totalChars: number;
    lengthDistribution: Record<string, number>; // length range -> count
  };
}

export interface ToolStatistics {
  toolName: string;
  totalCalls: number;
  validCalls: number;
  invalidCalls: number;
  validationRate: number;
  errorRate: number;
  fieldStatistics: Record<string, FieldStatistics>;
  stringFieldStatistics: Record<string, StringFieldStatistics>;
  commonErrors: Array<{
    error: string;
    count: number;
    percentage: number;
  }>;
  commonWarnings: Array<{
    warning: string;
    count: number;
    percentage: number;
  }>;
  averageInputSize: number; // in characters
  inputSizeDistribution: Record<string, number>; // size range -> count
}

export interface ToolUsageStat {
  count: number;
  percentage: number;
  uniqueAgents: number;
  uniqueFiles: number;
  averageInputSize: number;
  firstUsage: string;
  lastUsage: string;
}

export interface AgentStat {
  toolCallCount: number;
  uniqueTools: number;
  mostUsedTool: string;
}

export interface FileStat {
  toolCallCount: number;
  uniqueTools: number;
  agentCount: number;
}

export interface OverallStatistics {
  totalFiles: number;
  totalToolCalls: number;
  totalValidCalls: number;
  totalInvalidCalls: number;
  overallValidationRate: number;
  toolDistribution: Record<string, number>;
  toolStatistics: Record<string, ToolStatistics>;
  globalFieldStatistics: Record<string, FieldStatistics>;
  executionTime: number;
  timestamp: string;
}

// ============================================================================
// STATISTICAL ANALYZER CLASS
// ============================================================================

export class StatsAnalyzer {
  /**
   * Analyze validation results to generate comprehensive statistics
   */
  public analyzeValidationResults(
    validationResults: ValidationResult[],
    executionTime: number = 0
  ): OverallStatistics {
    const startTime = Date.now();

    // Initialize overall statistics
    const stats: OverallStatistics = {
      totalFiles: this.countUniqueFiles(validationResults),
      totalToolCalls: validationResults.length,
      totalValidCalls: validationResults.filter((r) => r.isValid).length,
      totalInvalidCalls: validationResults.filter((r) => !r.isValid).length,
      overallValidationRate: 0,
      toolDistribution: {},
      toolStatistics: {},
      globalFieldStatistics: {},
      executionTime: executionTime || Date.now() - startTime,
      timestamp: new Date().toISOString(),
    };

    // Calculate overall validation rate
    stats.overallValidationRate =
      stats.totalToolCalls > 0
        ? (stats.totalValidCalls / stats.totalToolCalls) * 100
        : 0;

    // Group results by tool name
    const resultsByTool = this.groupResultsByTool(validationResults);

    // Calculate tool distribution
    for (const [toolName, results] of Object.entries(resultsByTool)) {
      stats.toolDistribution[toolName] = results.length;
    }

    // Analyze each tool
    for (const [toolName, results] of Object.entries(resultsByTool)) {
      stats.toolStatistics[toolName] = this.analyzeToolResults(
        toolName,
        results
      );
    }

    // Calculate global field statistics
    stats.globalFieldStatistics =
      this.calculateGlobalFieldStatistics(validationResults);

    return stats;
  }

  /**
   * Analyze parsed tool calls to generate usage statistics
   */
  public analyzeParsedToolCalls(parsedToolCalls: ParsedToolCall[]): {
    toolUsageStats: Record<string, ToolUsageStat>;
    agentStats: Record<string, AgentStat>;
    fileStats: Record<string, FileStat>;
    temporalStats: {
      totalDuration: number;
      averageCallsPerAgent: number;
      toolUsageTimeline: Array<{
        timestamp: string;
        toolName: string;
        agentName: string;
      }>;
    };
  } {
    const totalCalls = parsedToolCalls.length;

    // Tool usage statistics
    const toolUsageStats: Record<string, ToolUsageStat> = {};
    const agentStats: Record<string, AgentStat> = {};
    const fileStats: Record<string, FileStat> = {};

    // Group by tool name
    const callsByTool = this.groupParsedCallsByTool(parsedToolCalls);

    for (const [toolName, calls] of Object.entries(callsByTool)) {
      const uniqueAgents = new Set(calls.map((c) => c.metadata.agentName)).size;
      const uniqueFiles = new Set(calls.map((c) => c.metadata.sourceFile)).size;
      const inputSizes = calls.map((c) => JSON.stringify(c.toolInput).length);
      const avgInputSize =
        inputSizes.length > 0
          ? inputSizes.reduce((sum, size) => sum + size, 0) / inputSizes.length
          : 0;

      toolUsageStats[toolName] = {
        count: calls.length,
        percentage: (calls.length / totalCalls) * 100,
        uniqueAgents,
        uniqueFiles,
        averageInputSize: Math.round(avgInputSize),
        firstUsage: calls[0]?.timestamp || "",
        lastUsage: calls[calls.length - 1]?.timestamp || "",
      };
    }

    // Agent statistics
    const callsByAgent = this.groupCallsByAgent(parsedToolCalls);
    for (const [agentName, calls] of Object.entries(callsByAgent)) {
      const toolCounts: Record<string, number> = {};
      for (const call of calls) {
        toolCounts[call.toolName] = (toolCounts[call.toolName] || 0) + 1;
      }

      const mostUsedTool =
        Object.entries(toolCounts).sort(([, a], [, b]) => b - a)[0]?.[0] || "";

      agentStats[agentName] = {
        toolCallCount: calls.length,
        uniqueTools: Object.keys(toolCounts).length,
        mostUsedTool,
      };
    }

    // File statistics
    const callsByFile = this.groupCallsByFile(parsedToolCalls);
    for (const [fileName, calls] of Object.entries(callsByFile)) {
      const uniqueTools = new Set(calls.map((c) => c.toolName)).size;
      const uniqueAgents = new Set(calls.map((c) => c.metadata.agentName)).size;

      fileStats[fileName] = {
        toolCallCount: calls.length,
        uniqueTools,
        agentCount: uniqueAgents,
      };
    }

    // Temporal statistics
    const timestamps = parsedToolCalls
      .map((c) => c.timestamp)
      .filter((t): t is string => Boolean(t));
    const totalDuration =
      timestamps.length > 1
        ? new Date(
            Math.max(...timestamps.map((t) => new Date(t).getTime()))
          ).getTime() -
          new Date(
            Math.min(...timestamps.map((t) => new Date(t).getTime()))
          ).getTime()
        : 0;

    const averageCallsPerAgent =
      Object.keys(agentStats).length > 0
        ? totalCalls / Object.keys(agentStats).length
        : 0;

    const toolUsageTimeline = parsedToolCalls
      .filter((c): c is ParsedToolCall & { timestamp: string } =>
        Boolean(c.timestamp)
      )
      .map((c) => ({
        timestamp: c.timestamp,
        toolName: c.toolName,
        agentName: c.metadata.agentName,
      }))
      .sort(
        (a, b) =>
          new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );

    return {
      toolUsageStats,
      agentStats,
      fileStats,
      temporalStats: {
        totalDuration,
        averageCallsPerAgent: Math.round(averageCallsPerAgent * 100) / 100,
        toolUsageTimeline,
      },
    };
  }

  /**
   * Compare validation results against expected patterns
   */
  public compareAgainstExpectedPatterns(
    stats: OverallStatistics,
    expectedPatterns: {
      expectedTools: string[];
      minValidationRate: number;
      expectedFieldPatterns: Record<
        string,
        {
          minPresenceRate: number;
          expectedType: string;
        }
      >;
    }
  ): {
    patternMatches: boolean;
    issues: string[];
    recommendations: string[];
  } {
    const issues: string[] = [];
    const recommendations: string[] = [];

    // Check validation rate
    if (stats.overallValidationRate < expectedPatterns.minValidationRate) {
      issues.push(
        `Validation rate ${stats.overallValidationRate.toFixed(1)}% is below expected ${expectedPatterns.minValidationRate}%`
      );
      recommendations.push(
        "Review common validation errors and update schemas or fix data"
      );
    }

    // Check for missing expected tools
    const actualTools = Object.keys(stats.toolDistribution);
    const missingTools = expectedPatterns.expectedTools.filter(
      (tool) => !actualTools.includes(tool)
    );
    if (missingTools.length > 0) {
      issues.push(`Missing expected tools: ${missingTools.join(", ")}`);
      recommendations.push(
        "Verify tool call extraction logic and data completeness"
      );
    }

    // Check field patterns
    for (const [fieldName, expectedPattern] of Object.entries(
      expectedPatterns.expectedFieldPatterns
    )) {
      const globalField = stats.globalFieldStatistics[fieldName];
      if (!globalField) {
        issues.push(
          `Expected field "${fieldName}" not found in any tool calls`
        );
        continue;
      }

      if (globalField.presenceRate < expectedPattern.minPresenceRate) {
        issues.push(
          `Field "${fieldName}" presence rate ${globalField.presenceRate.toFixed(1)}% is below expected ${expectedPattern.minPresenceRate}%`
        );
      }

      const dominantType = Object.entries(globalField.dataTypes).sort(
        ([, a], [, b]) => b - a
      )[0]?.[0];
      if (dominantType !== expectedPattern.expectedType) {
        issues.push(
          `Field "${fieldName}" has unexpected dominant type "${dominantType}", expected "${expectedPattern.expectedType}"`
        );
      }
    }

    return {
      patternMatches: issues.length === 0,
      issues,
      recommendations,
    };
  }

  // ============================================================================
  // PRIVATE HELPER METHODS
  // ============================================================================

  private countUniqueFiles(results: ValidationResult[]): number {
    const files = new Set(
      results.map((r) => r.metadata?.sourceFile).filter(Boolean)
    );
    return files.size;
  }

  private groupResultsByTool(
    results: ValidationResult[]
  ): Record<string, ValidationResult[]> {
    const grouped: Record<string, ValidationResult[]> = {};
    for (const result of results) {
      if (!grouped[result.toolName]) {
        grouped[result.toolName] = [];
      }
      grouped[result.toolName]?.push(result);
    }
    return grouped;
  }

  private analyzeToolResults(
    toolName: string,
    results: ValidationResult[]
  ): ToolStatistics {
    const validResults = results.filter((r) => r.isValid);
    const invalidResults = results.filter((r) => !r.isValid);

    // Collect all field statistics
    const fieldStats = this.calculateFieldStatistics(results);
    const stringFieldStats = this.calculateStringFieldStatistics(results);

    // Collect error statistics
    const errorCounts: Record<string, number> = {};
    const warnigCounts: Record<string, number> = {};

    for (const result of invalidResults) {
      for (const error of result.errors) {
        errorCounts[error.message] = (errorCounts[error.message] || 0) + 1;
      }
    }

    for (const result of results) {
      for (const warning of result.warnings) {
        warnigCounts[warning] = (warnigCounts[warning] || 0) + 1;
      }
    }

    // Calculate input size statistics
    const inputSizes = results.map((r) => JSON.stringify(r.toolInput).length);
    const avgInputSize =
      inputSizes.length > 0
        ? inputSizes.reduce((sum, size) => sum + size, 0) / inputSizes.length
        : 0;

    const inputSizeDistribution = this.calculateSizeDistribution(inputSizes);

    return {
      toolName,
      totalCalls: results.length,
      validCalls: validResults.length,
      invalidCalls: invalidResults.length,
      validationRate:
        results.length > 0 ? (validResults.length / results.length) * 100 : 0,
      errorRate:
        results.length > 0 ? (invalidResults.length / results.length) * 100 : 0,
      fieldStatistics: fieldStats,
      stringFieldStatistics: stringFieldStats,
      commonErrors: Object.entries(errorCounts)
        .map(([error, count]) => ({
          error,
          count,
          percentage: (count / invalidResults.length) * 100,
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      commonWarnings: Object.entries(warnigCounts)
        .map(([warning, count]) => ({
          warning,
          count,
          percentage: (count / results.length) * 100,
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      averageInputSize: Math.round(avgInputSize),
      inputSizeDistribution,
    };
  }

  private calculateFieldStatistics(
    results: ValidationResult[]
  ): Record<string, FieldStatistics> {
    const fieldStats: Record<string, FieldStatistics> = {};
    const allFields = new Set<string>();

    // Collect all field names
    for (const result of results) {
      for (const fieldName of Object.keys(result.toolInput)) {
        allFields.add(fieldName);
      }
    }

    // Calculate statistics for each field
    for (const fieldName of allFields) {
      const fieldValues: unknown[] = [];
      const dataTypes: Record<string, number> = {};
      let presentCount = 0;

      for (const result of results) {
        if (fieldName in result.toolInput) {
          presentCount++;
          const value = result.toolInput[fieldName];
          fieldValues.push(value);

          const type = Array.isArray(value) ? "array" : typeof value;
          dataTypes[type] = (dataTypes[type] || 0) + 1;
        }
      }

      const uniqueValues = new Set(fieldValues.map((v) => JSON.stringify(v)))
        .size;
      const sampleValues = [...new Set(fieldValues.slice(0, 5))]; // First 5 unique values

      fieldStats[fieldName] = {
        fieldName,
        totalOccurrences: results.length,
        presentCount,
        missingCount: results.length - presentCount,
        presenceRate: (presentCount / results.length) * 100,
        dataTypes,
        uniqueValues,
        sampleValues,
      };
    }

    return fieldStats;
  }

  private calculateStringFieldStatistics(
    results: ValidationResult[]
  ): Record<string, StringFieldStatistics> {
    const stringFieldStats: Record<string, StringFieldStatistics> = {};
    const fieldStats = this.calculateFieldStatistics(results);

    for (const [fieldName, baseStats] of Object.entries(fieldStats)) {
      // Only process fields that are primarily strings
      if (
        !baseStats.dataTypes.string ||
        baseStats.dataTypes.string < baseStats.presentCount * 0.8
      ) {
        continue;
      }

      const stringValues: string[] = [];
      for (const result of results) {
        const value = result.toolInput[fieldName];
        if (typeof value === "string") {
          stringValues.push(value);
        }
      }

      if (stringValues.length === 0) continue;

      const lengths = stringValues.map((s) => s.length);
      const sortedLengths = [...lengths].sort((a, b) => a - b);
      const medianIndex = Math.floor(sortedLengths.length / 2);
      const medianLength = sortedLengths[medianIndex] ?? 0; // Use nullish coalescing for safety
      const avgLength =
        lengths.reduce((sum, len) => sum + len, 0) / lengths.length;
      const totalChars = lengths.reduce((sum, len) => sum + len, 0);

      const lengthDistribution = this.calculateLengthDistribution(lengths);

      stringFieldStats[fieldName] = {
        ...baseStats,
        stringStats: {
          minLength: Math.min(...lengths),
          maxLength: Math.max(...lengths),
          avgLength: Math.round(avgLength * 100) / 100,
          medianLength,
          totalChars,
          lengthDistribution,
        },
      };
    }

    return stringFieldStats;
  }

  private calculateGlobalFieldStatistics(
    results: ValidationResult[]
  ): Record<string, FieldStatistics> {
    return this.calculateFieldStatistics(results);
  }

  private calculateSizeDistribution(sizes: number[]): Record<string, number> {
    const distribution: Record<string, number> = {
      "0-100": 0,
      "101-500": 0,
      "501-1000": 0,
      "1001-5000": 0,
      "5001+": 0,
    };

    for (const size of sizes) {
      if (size <= 100) distribution["0-100"] = (distribution["0-100"] ?? 0) + 1;
      else if (size <= 500)
        distribution["101-500"] = (distribution["101-500"] ?? 0) + 1;
      else if (size <= 1000)
        distribution["501-1000"] = (distribution["501-1000"] ?? 0) + 1;
      else if (size <= 5000)
        distribution["1001-5000"] = (distribution["1001-5000"] ?? 0) + 1;
      else distribution["5001+"] = (distribution["5001+"] ?? 0) + 1;
    }

    return distribution;
  }

  private calculateLengthDistribution(
    lengths: number[]
  ): Record<string, number> {
    const distribution: Record<string, number> = {
      "0-50": 0,
      "51-100": 0,
      "101-500": 0,
      "501-1000": 0,
      "1001+": 0,
    };

    for (const length of lengths) {
      if (length <= 50) distribution["0-50"] = (distribution["0-50"] ?? 0) + 1;
      else if (length <= 100)
        distribution["51-100"] = (distribution["51-100"] ?? 0) + 1;
      else if (length <= 500)
        distribution["101-500"] = (distribution["101-500"] ?? 0) + 1;
      else if (length <= 1000)
        distribution["501-1000"] = (distribution["501-1000"] ?? 0) + 1;
      else distribution["1001+"] = (distribution["1001+"] ?? 0) + 1;
    }

    return distribution;
  }

  private groupParsedCallsByTool(
    calls: ParsedToolCall[]
  ): Record<string, ParsedToolCall[]> {
    const grouped: Record<string, ParsedToolCall[]> = {};
    for (const call of calls) {
      if (!grouped[call.toolName]) {
        grouped[call.toolName] = [];
      }
      grouped[call.toolName]?.push(call);
    }
    return grouped;
  }

  private groupCallsByAgent(
    calls: ParsedToolCall[]
  ): Record<string, ParsedToolCall[]> {
    const grouped: Record<string, ParsedToolCall[]> = {};
    for (const call of calls) {
      const agentName = call.metadata.agentName;
      if (!grouped[agentName]) {
        grouped[agentName] = [];
      }
      grouped[agentName].push(call);
    }
    return grouped;
  }

  private groupCallsByFile(
    calls: ParsedToolCall[]
  ): Record<string, ParsedToolCall[]> {
    const grouped: Record<string, ParsedToolCall[]> = {};
    for (const call of calls) {
      const fileName = call.metadata.sourceFile;
      if (!grouped[fileName]) {
        grouped[fileName] = [];
      }
      grouped[fileName].push(call);
    }
    return grouped;
  }
}

// ============================================================================
// SINGLETON INSTANCE AND CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Default stats analyzer instance
 */
export const statsAnalyzer = new StatsAnalyzer();

/**
 * Analyze validation results (convenience function)
 */
export function analyzeValidationResults(
  validationResults: ValidationResult[],
  executionTime?: number
): OverallStatistics {
  return statsAnalyzer.analyzeValidationResults(
    validationResults,
    executionTime
  );
}

/**
 * Analyze parsed tool calls (convenience function)
 */
export function analyzeParsedToolCalls(parsedToolCalls: ParsedToolCall[]) {
  return statsAnalyzer.analyzeParsedToolCalls(parsedToolCalls);
}
