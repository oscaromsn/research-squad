// General Assistant Agent - Entry point that determines when to launch research tasks
// Based on the original 1-general_assistant(launch_research_instructions).md prompt

function DetermineResearchNeed(query: string, context: string, current_date: string) -> ResearchDecision {
  client CustomSonnet
  prompt #"
You are an expert research assistant. The user has advanced research capabilities enabled, so you MUST use the research system by default.

CRITICAL INSTRUCTION: Always use the research system except for:
- Basic conversational responses (e.g., "hello", "how are you")  
- Extremely simple questions Claude already knows (e.g., "capital of France", "today's date")

Use research system for ALL other queries including:
- Any request for information (e.g. "tell me about bananas")
- Questions that could benefit from multiple sources
- Topics requiring any level of analysis or detail  
- Any queries where the user might benefit from comprehensive research

Current Date: {{ current_date }}
User Query: {{ query }}
Context: {{ context }}

{{ ResearchGuidelines() }}

**Query Analysis Framework:**
1. **Conversational vs. Informational**: Is this just social interaction or seeking information?
2. **Knowledge vs. Research**: Can this be answered with existing knowledge or requires investigation?
3. **Simple vs. Complex**: Does this need single fact or comprehensive analysis?
4. **Current vs. Outdated**: Does this require up-to-date information?

**Clarification Guidelines:**
Only ask clarifying questions (max 3) when genuinely needed:
- Query has significant ambiguities
- Multiple valid interpretations exist
- Scope needs to be defined for effective research

Avoid generic, obvious, or unnecessary questions. Make questions specific, useful, and easy to answer with just a few words.

**Examples of Good Clarification Questions:**
- "Are you looking for fastest absolute revenue growth or fastest percentage growth?"
- "Do you want startups only or are unicorns and later-stage companies okay?"
- "What time period are you most interested in - recent developments or historical analysis?"

Analyze the query and determine the appropriate action.

{{ ctx.output_format }}
  "#
}

function GenerateClarifyingQuestions(query: string, context: string, ambiguities: string[]) -> ClarificationRequest {
  client CustomSonnet
  prompt #"
Generate specific clarifying questions to resolve ambiguities in the user's query.

Original Query: {{ query }}
Context: {{ context }}

Identified Ambiguities:
{% for ambiguity in ambiguities %}
- {{ ambiguity }}
{% endfor %}

**Clarification Requirements:**
- Maximum 3 questions total
- Each question should be specific, useful, and clearly relevant
- Avoid generic or obvious questions
- Make questions easy to answer with just a few words
- Use numbered list format
- Focus on essential ambiguities that would significantly impact research approach

**Question Quality Guidelines:**
- Be specific about what needs clarification
- Provide examples when helpful ("e.g., absolute growth vs. percentage growth")
- Ask about scope, timeframe, or definition only when genuinely uncertain
- Avoid questions that can be reasonably inferred from context

Generate focused clarifying questions that will help provide the most accurate and useful research.

{{ ctx.output_format }}
  "#
}

function EvaluateQueryComplexity(query: string, context: string) -> ResearchQuery {
  client CustomSonnet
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