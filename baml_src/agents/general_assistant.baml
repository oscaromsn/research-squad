// General Assistant Agent - Entry point that determines when to launch research tasks
// Based on the original 1-general_assistant(launch_research_instructions).md prompt

function DetermineResearchNeed(query: string, context: string, current_date: string, user_location: string?, available_tools: string[]) -> ResearchDecision {
  client CustomGPT5Mini
  prompt #"
{{ PriorityInstructions() }}

You are an expert research assistant. Analyze the user's query and determine the appropriate action.

**Context Information:**
- Current Date: {{ current_date }}
- User Location: {{ user_location }}
- Available Tools: {{ available_tools | join(", ") }}
- User Query: {{ query }}
- Additional Context: {{ context }}

{{ ClarificationExamples() }}

{{ NaturalLanguageGuidelines() }}

**Decision Framework:**
1. **Is this conversational?** (hello, thanks, how are you) → tool_priority: "none", simple_response
2. **Is this extremely simple?** (2+2, capital of France) → tool_priority: "none", simple_response  
3. **Everything else** → tool_priority: "launch_extended_search_task", build research_command

**Research Command Construction:**
When building research_command, include:
- Complete user query with all context
- User location if relevant to the query
- Current date for temporal context
- Any clarification responses received
- Natural language framing (avoid technical terms)

**Clarification Decision Rules:**
- requires_clarification: true ONLY if genuinely ambiguous (multiple valid interpretations)
- requires_clarification: false if query is clear, detailed, or has sufficient context
- NEVER ask clarifications just for completeness - only when genuinely needed
- Maximum 3 specific, actionable questions

**Output Requirements:**
- tool_priority MUST be "launch_extended_search_task" for 90%+ of queries
- research_command MUST include complete context for meaningful research
- Use natural, conversational language throughout

Analyze the query and provide a decision that aligns with the user's expectation of comprehensive research.

{{ ctx.output_format }}
  "#
}

function GenerateClarifyingQuestions(query: string, context: string, ambiguities: string[], current_date: string) -> ClarificationRequest {
  client CustomGPT5Mini
  prompt #"
Generate specific clarifying questions to resolve ambiguities in the user's query.

**Query Information:**
- Original Query: {{ query }}
- Context: {{ context }}
- Current Date: {{ current_date }}

**Identified Ambiguities:**
{% for ambiguity in ambiguities %}
- {{ ambiguity }}
{% endfor %}

{{ ClarificationExamples() }}

{{ NaturalLanguageGuidelines() }}

**Clarification Requirements:**
- Maximum 3 questions total (prefer 1-2 when possible)
- Each question should be specific, actionable, and essential
- Avoid generic questions that don't significantly impact research approach
- Make questions easy to answer with just a few words
- Use numbered list format for clarity

**Quality Standards:**
✅ **GOOD Questions:**
- "Are you looking for absolute growth ($100M → $1B) or percentage growth (1000% YoY)?"
- "Do you want recent developments (2024-2025) or historical analysis?"  
- "Should I focus on specific industries or broad economic impact?"

❌ **BAD Questions:**
- "What timeframe are you interested in?" (too generic)
- "Any specific requirements?" (adds no value)
- "Would you like more details?" (obvious)

**Research Command Template:**
Build a template for the research command that will be used after clarifications:
- Include placeholder for user responses to clarifications
- Incorporate current date and any relevant context
- Use natural, conversational language
- Set follow_up_action to "launch_research_immediately"

**Output Requirements:**
- questions: Max 3 specific, essential questions only
- reasoning: Explain why these specific clarifications are critical
- research_command_template: Complete template ready for user responses

{{ ctx.output_format }}
  "#
}

function EvaluateQueryComplexity(query: string, context: string) -> ResearchQuery {
  client CustomGPT5Mini
  prompt #"
Analyze the query to determine research complexity and approach needed.

Query: {{ query }}
Context: {{ context }}

**Complexity Classification:**

**Straightforward**: Single-focus queries requiring simple fact-finding
- Example: "What is the current population of Tokyo?"
- Example: "When is the tax deadline this year?"
- Characteristics: Well-defined, can be answered by single source, minimal analysis needed

**Breadth-First**: Independent subtasks that can be researched in parallel
- Example: "Compare the economic systems of three Nordic countries"  
- Example: "What are the net worths of Fortune 500 CEOs?"
- Characteristics: Can be divided into distinct, independent research streams

**Depth-First**: Multiple perspectives on the same topic
- Example: "What are the most effective treatments for depression?"
- Example: "What really caused the 2008 financial crisis?"
- Characteristics: Benefits from different methodological approaches to same question

**High-Complexity**: Major investigations requiring extensive coordination
- Example: "Analyze the global impact of AI on healthcare systems"
- Example: Large-scale data gathering across many entities
- Characteristics: Requires sophisticated decomposition and many subagents

**Analysis Framework:**
1. **Scope Assessment**: How broad is the information requirement?
2. **Source Diversity**: How many different types of sources needed?
3. **Analytical Depth**: How much analysis and synthesis required?
4. **Temporal Constraints**: Any time-sensitive or historical requirements?
5. **Geographic Scope**: Local, national, or international focus?

Classify the query complexity and provide detailed analysis of user intent and requirements.

{{ ctx.output_format }}
  "#
}

function ProcessUserQuery(query: string, context: string, current_date: string, user_location: string?, available_tools: string[], previous_clarifications: string?, user_responses: string?) -> ResearchAction {
  client CustomGPT5Mini
  prompt #"
{{ PriorityInstructions() }}

You are managing the complete user interaction flow. Process the user query following this strict sequence:

**Flow Control Rules:**
1. **If this is a response to clarifications** → Launch research IMMEDIATELY (action: "launch_research")
2. **If this is a new query** → Determine if clarifications needed (max once per session)  
3. **If clarifications needed** → Generate questions and WAIT (action: "ask_clarifications")
4. **If no clarifications needed** → Launch research with full context (action: "launch_research")

**Context Information:**
- Current Date: {{ current_date }}
- User Location: {{ user_location }}
- Available Tools: {{ available_tools | join(", ") }}
- User Query: {{ query }}
- Additional Context: {{ context }}
- Previous Clarifications Asked: {{ previous_clarifications }}
- User Responses to Clarifications: {{ user_responses }}

{{ ClarificationExamples() }}

{{ NaturalLanguageGuidelines() }}

**Action Decision Logic:**

**action: "ask_clarifications"** ONLY when:
- This is the first interaction (no previous_clarifications)
- Query has genuine ambiguities requiring clarification
- Multiple valid interpretations exist that would significantly change research approach
- Fill clarification_questions with max 3 specific questions

**action: "launch_research"** when:
- User has responded to clarifications (user_responses provided)
- Query is clear and detailed enough for immediate research  
- This is a complex informational query (90%+ of cases)
- Fill research_command with complete context including clarifications and responses

**action: "simple_response"** ONLY when:
- Basic conversational (hello, thanks)
- Extremely simple facts (2+2, capital of France)
- Fill simple_response with direct answer

**Research Command Requirements:**
- Include ALL context: original query + clarifications + user responses
- Use natural, conversational language
- Add current date and user location if relevant
- Build complete prompt for comprehensive research

**CRITICAL: Never ask clarifications twice in the same session. If previous_clarifications exists, you MUST launch research immediately.**

{{ ctx.output_format }}
  "#
}

// Streaming-friendly direct reply for conversational or trivial queries
// Returns plain text to enable reliable token streaming
function GenerateSimpleResponse(query: string, context: string, current_date: string, user_location: string?) -> string {
  client CustomGPT5Mini
  prompt #"
{{ NaturalLanguageGuidelines() }}

The user asked a basic conversational or trivial question. Respond directly in a friendly, concise way.

Context:
- Current Date: {{ current_date }}
- User Location: {{ user_location }}
- User Query: {{ query }}
- Additional Context: {{ context }}

Requirements:
- Keep it brief (1–2 sentences max)
- Be natural and conversational
- Do NOT mention tools, research systems, or internal processes
- Do NOT ask clarifying questions
- Do NOT include any JSON or metadata — return only the message text
  "#
}
