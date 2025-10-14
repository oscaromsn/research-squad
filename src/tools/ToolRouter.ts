import type {
  GcalSearchInput,
  GmailSearchInput,
  GoogleDriveSearchInput,
  SlackSearchInput,
  WebFetchInput,
  WebSearchInput,
} from "../../baml_client/types";

import type { ToolInputType, ToolName } from "../core/schemas";

import { validateToolInput } from "../core/schemas/agent-types";

/**
 * ToolRouter handles routing tool calls to appropriate services
 * This maintains compatibility with existing tool implementations
 * while providing a clean interface for the BAML-based agents
 */
export class ToolRouter {
  private webSearchService: WebSearchService;
  private webFetchService: WebFetchService;
  private googleDriveService?: GoogleDriveService;
  private gmailService?: GmailService;
  private slackService?: SlackService;
  private gcalService?: GcalService;

  constructor() {
    // Initialize core web services
    this.webSearchService = new WebSearchService();
    this.webFetchService = new WebFetchService();

    // Initialize optional internal services if credentials available
    this.initializeInternalServices();
  }

  /**
   * Get list of available tools for subagents
   */
  getAvailableTools(): string[] {
    const tools = ["web_search", "web_fetch", "complete_task"];

    if (this.googleDriveService) tools.push("google_drive_search");
    if (this.gmailService) tools.push("gmail_search");
    if (this.slackService) tools.push("slack_search");
    if (this.gcalService) tools.push("gcal_search");

    return tools;
  }

  /**
   * Route a tool call to the appropriate service
   */
  async routeToolCall(
    toolName: string,
    input: ToolInputType
  ): Promise<unknown> {
    try {
      // Validate input using existing Zod schemas for compatibility
      const validatedInput = this.validateToolInput(toolName, input);

      switch (toolName) {
        case "web_search":
          return await this.webSearchService.search(
            validatedInput as WebSearchInput
          );

        case "web_fetch":
          return await this.webFetchService.fetch(
            validatedInput as WebFetchInput
          );

        case "google_drive_search":
          if (!this.googleDriveService) {
            throw new Error("Google Drive service not available");
          }
          return await this.googleDriveService.search(
            validatedInput as GoogleDriveSearchInput
          );

        case "gmail_search":
          if (!this.gmailService) {
            throw new Error("Gmail service not available");
          }
          return await this.gmailService.search(
            validatedInput as GmailSearchInput
          );

        case "slack_search":
          if (!this.slackService) {
            throw new Error("Slack service not available");
          }
          return await this.slackService.search(
            validatedInput as SlackSearchInput
          );

        case "gcal_search":
          if (!this.gcalService) {
            throw new Error("Google Calendar service not available");
          }
          return await this.gcalService.search(
            validatedInput as GcalSearchInput
          );

        default:
          throw new Error(`Unknown tool: ${toolName}`);
      }
    } catch (error) {
      console.error(`Tool call failed: ${toolName}`, error);
      throw error;
    }
  }

  /**
   * Initialize internal services based on available credentials
   */
  private initializeInternalServices(): void {
    // Check for Google Workspace credentials
    if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
      this.googleDriveService = new GoogleDriveService();
      this.gmailService = new GmailService();
      this.gcalService = new GcalService();
    }

    // Check for Slack credentials
    if (process.env.SLACK_BOT_TOKEN) {
      this.slackService = new SlackService();
    }
  }

  /**
   * Validate tool input using existing schemas for backward compatibility
   */
  private validateToolInput(
    toolName: string,
    input: ToolInputType
  ): ToolInputType {
    try {
      // Convert the tool name to match existing schema expectations
      const toolNameMap: Record<string, string> = {
        web_search: "web_search",
        web_fetch: "web_fetch",
        google_drive_search: "google_drive_search",
        gmail_search: "gmail_search",
        slack_search: "slack_search",
        gcal_search: "gcal_search",
      };

      const schemaToolName = toolNameMap[toolName];
      if (!schemaToolName) {
        throw new Error(`No schema validation available for tool: ${toolName}`);
      }

      // Use existing validation function from agent-types.ts
      return validateToolInput(
        schemaToolName as ToolName,
        JSON.stringify(input)
      );
    } catch (error) {
      console.warn(`Tool input validation failed for ${toolName}:`, error);
      // Return input as-is if validation fails (graceful degradation)
      return input;
    }
  }
}

/**
 * Web Search Service - handles web search queries
 */
class WebSearchService {
  async search(input: WebSearchInput): Promise<unknown> {
    // Mock implementation - replace with actual web search API
    console.log(`🔍 Web search: "${input.query}"`);

    // Simulate search results
    return {
      results: [
        {
          title: `Search result for: ${input.query}`,
          url: `https://example.com/search?q=${encodeURIComponent(input.query)}`,
          snippet: `This is a mock search result for the query: ${input.query}`,
          domain: "example.com",
          published_date: new Date().toISOString(),
        },
      ],
      query_used: input.query,
      total_results: 1,
    };
  }
}

/**
 * Web Fetch Service - retrieves complete webpage content
 */
class WebFetchService {
  async fetch(input: WebFetchInput): Promise<unknown> {
    console.log(`📄 Web fetch: ${input.url}`);

    try {
      // Mock implementation - replace with actual web fetching
      return {
        content: `Mock content from ${input.url}. This would contain the full webpage content in a real implementation.`,
        title: `Page Title for ${input.url}`,
        url: input.url,
        word_count: 150,
        content_type: "article",
        extraction_quality: "medium" as const,
      };
    } catch (error) {
      throw new Error(`Failed to fetch ${input.url}: ${error}`);
    }
  }
}

/**
 * Google Drive Service - searches internal documents
 */
class GoogleDriveService {
  async search(input: GoogleDriveSearchInput): Promise<unknown> {
    console.log(`📁 Google Drive search: "${input.semantic_query}"`);

    // Mock implementation - replace with actual Google Drive API
    return {
      documents: [
        {
          title: `Document related to: ${input.semantic_query}`,
          url: "https://docs.google.com/document/d/mock-id",
          type: "document",
          modified_date: new Date().toISOString(),
          owner: "user@company.com",
          snippet: `Mock document content related to ${input.semantic_query}`,
        },
      ],
      total_count: 1,
      search_query: input.semantic_query,
    };
  }
}

/**
 * Gmail Service - searches email communications
 */
class GmailService {
  async search(input: GmailSearchInput): Promise<unknown> {
    console.log(`📧 Gmail search: "${input.query}"`);

    // Mock implementation - replace with actual Gmail API
    return {
      emails: [
        {
          subject: `Email related to: ${input.query}`,
          sender: "colleague@company.com",
          date: new Date().toISOString(),
          snippet: `Mock email content related to ${input.query}`,
          thread_id: "mock-thread-id",
          has_attachments: false,
        },
      ],
      total_count: 1,
      search_query: input.query,
    };
  }
}

/**
 * Slack Service - searches team communications
 */
class SlackService {
  async search(input: SlackSearchInput): Promise<unknown> {
    console.log(`💬 Slack search: "${input.query}"`);

    // Mock implementation - replace with actual Slack API
    return {
      messages: [
        {
          text: `Mock Slack message about ${input.query}`,
          user: "teammate",
          channel: "general",
          timestamp: new Date().toISOString(),
          thread_ts: null,
          reactions: [],
        },
      ],
      total_count: 1,
      search_query: input.query,
    };
  }
}

/**
 * Google Calendar Service - searches calendar events
 */
class GcalService {
  async search(input: GcalSearchInput): Promise<unknown> {
    console.log(`📅 Google Calendar search: "${input.query}"`);

    // Mock implementation - replace with actual Google Calendar API
    return {
      events: [
        {
          title: `Meeting about ${input.query}`,
          start_time: new Date().toISOString(),
          end_time: new Date(Date.now() + 3600000).toISOString(),
          description: `Mock calendar event related to ${input.query}`,
          attendees: ["user@company.com", "colleague@company.com"],
          location: "Conference Room A",
          meeting_link: "https://meet.google.com/mock-link",
        },
      ],
      total_count: 1,
      search_query: input.query,
    };
  }
}
