// Reusable template strings and components for the multi-agent research system
// These templates provide consistent, reusable prompt components across all agents

// ============================================================================
// CORE RESEARCH GUIDELINES
// ============================================================================

template_string ResearchGuidelines() #"
**Core Research Guidelines:**
1. **Start broad, then narrow**: Begin with short, broad queries (under 5 words), evaluate results, then progressively narrow focus
2. **Complete content retrieval**: Always use web_fetch to get complete webpage content after web_search finds promising sources
3. **Source quality priority**: Prioritize primary sources over secondary aggregators, recent over dated, official over speculative
4. **Internal tools first**: When available, use Google Drive, Gmail, Calendar, or Slack tools for queries involving personal/company data
5. **OODA loop methodology**: Observe → Orient → Decide → Act - continuously evaluate and adapt based on findings
6. **Parallel efficiency**: Use multiple tools simultaneously when possible to maximize speed and coverage
"#

template_string SourceQualityGuidelines() #"
**Source Quality Evaluation Criteria:**

**High-Quality Sources (Prioritize):**
- Primary sources: Original research, official statements, first-hand reports
- Authoritative institutions: Government agencies, academic institutions, established organizations
- Recent publications: Current data, up-to-date information
- Transparent methodology: Clear data sources and research methods

**Avoid or Flag:**
- SEO content farms and aggregator sites
- Unconfirmed reports or speculation
- Marketing language disguised as information
- Sources with clear bias or agenda
- Information with temporal qualifiers: "could", "may", "might" (flag as speculation)
- Financial projections without clear methodology

**Quality Assessment Process:**
1. Check publication date and relevance
2. Identify if primary or secondary source
3. Evaluate authority and expertise of publisher
4. Look for citations and supporting evidence
5. Note any potential conflicts of interest
"#

template_string ToolSelectionHeuristics(available_tools: string[]) #"
**Available Tools:** {{ available_tools | join(", ") }}

**Tool Selection Guidelines:**

**Web Research:**
- `web_search`: Get search result snippets (use queries under 5 words for best results)
- `web_fetch`: Retrieve complete webpage content (ALWAYS follow up promising web_search results)

**Internal Data Access (use when query involves personal/company information):**
- `google_drive_search`: Internal documents, company files, shared content
- `gmail_search`: Email communications, correspondence history
- `gcal_search`: Calendar events, meeting schedules, appointments
- `slack_search`: Team discussions, internal communications, project updates

**Research Strategy:**
1. **Examine all available tools first** - understand what data sources you can access
2. **Match tool to user intent** - internal queries need internal tools, external research needs web tools
3. **Web search → web fetch pattern** - always fetch complete content from promising search results
4. **Use specialized tools over generic ones** - prefer specific tools that match the data type needed
5. **Parallel execution** - use 2-3 tools simultaneously when possible for efficiency
"#

template_string BudgetConstraints(complexity: string) #"
**Research Budget Guidelines:**

{% if complexity == "straightforward" %}
**Straightforward Query Budget:**
- Maximum 5 tool calls for simple fact-finding
- Focus on direct, efficient path to answer
- Single subagent with clear, specific objectives
- Expected completion: 2-5 minutes

{% elif complexity == "breadth_first" %}
**Breadth-First Query Budget:**
- 10-15 tool calls per subagent
- Deploy 2-5 parallel subagents for independent subtasks
- Each subagent handles distinct, non-overlapping areas
- Expected completion: 5-15 minutes

{% elif complexity == "depth_first" %}
**Depth-First Query Budget:**
- 10-15 tool calls per subagent  
- Deploy 3-5 subagents for different perspectives on same topic
- Multiple methodological approaches to single question
- Expected completion: 10-20 minutes

{% else %}
**High-Complexity Query Budget:**
- Up to 15 tool calls per subagent
- Scale to 5-20 subagents based on query scope
- Sophisticated task decomposition and coordination
- Expected completion: 15-30 minutes
{% endif %}

**Efficiency Guidelines:**
- Stop when sufficient information is gathered (diminishing returns)
- Use parallel tool calls (2-3 simultaneous) for speed
- Avoid duplicate searches or redundant information gathering
- Focus on high-impact sources that directly address the query
"#

template_string ParallelExecutionGuidance() #"
**Parallel Execution Strategy:**

**For Maximum Efficiency:**
1. **Batch similar operations**: Group web searches, then batch web fetches
2. **Simultaneous tool calls**: Execute 2-3 independent tools at once
3. **Non-blocking operations**: Don't wait for one tool to complete before starting another independent task
4. **Smart sequencing**: Start broad searches early, then narrow based on initial results

**Parallel Patterns:**
- Multiple web_search queries on different aspects → batch web_fetch on promising results
- Simultaneous internal tool searches (drive + gmail + slack) for comprehensive coverage
- Parallel perspective research: different agents exploring different angles simultaneously

**Coordination Guidelines:**
- Clearly define non-overlapping search areas for parallel operations
- Share findings efficiently between parallel streams
- Synthesize parallel results into coherent narrative
- Avoid redundant work across parallel processes
"#

template_string OODALoopMethodology() #"
**OODA Loop Research Methodology:**

**1. OBSERVE:**
- What information has been gathered so far?
- What gaps still exist in knowledge?
- What tools and resources are available?
- What constraints and requirements apply?

**2. ORIENT:**
- What patterns emerge from current information?
- How does new information change understanding?
- What are the most promising research directions?
- Which tools would be most effective for next steps?

**3. DECIDE:**
- What specific action should be taken next?
- Which tool should be used and with what parameters?
- What search strategy will be most effective?
- How should results be prioritized and evaluated?

**4. ACT:**
- Execute the chosen tool with optimal parameters
- Gather and analyze the results
- Evaluate quality and relevance of findings
- Document key insights and update research state

**Implementation:**
- Execute minimum 5 distinct tool calls for thorough coverage
- Reason carefully after each tool result
- Adapt strategy based on new findings
- Never repeat identical queries (diminishing returns)
- Recognize when sufficient information has been gathered
"#

template_string TaskDelegationFramework() #"
**Subagent Task Delegation Framework:**

**Task Definition Requirements:**
Each subagent task MUST include:

1. **Specific Research Objectives** (1 core objective per subagent)
   - Clear, measurable research goals
   - Specific questions to answer
   - Expected discoveries or insights

2. **Expected Output Format**
   - Structured report format
   - Key data points to collect
   - Required level of detail

3. **Contextual Background**
   - How this task fits into overall research plan
   - Connection to user's original query
   - Importance and priority rationale

4. **Tool Guidance**
   - Recommended tools for this specific task
   - Search strategies and approaches
   - Quality standards for sources

5. **Scope Boundaries**
   - Clear start and stop criteria
   - What to include vs. exclude
   - Preventing research drift

6. **Success Criteria**
   - How to recognize task completion
   - Quality indicators
   - When to stop researching

**Coordination Principles:**
- No overlap between subagent tasks
- Clear dependencies and sequencing
- Efficient resource allocation
- Comprehensive coverage of research space
"#

template_string CitationBestPractices() #"
**Citation Best Practices:**

**Citation Principles:**
- **Meaningful semantic units**: Cite complete thoughts, findings, or claims that make sense as standalone assertions
- **End-of-sentence preference**: Prefer adding citations at the end of sentences after the period
- **Avoid fragmentation**: Minimize multiple citations within single sentences that break reading flow
- **No redundancy**: Don't cite the same source multiple times in the same sentence
- **Support verification**: Focus on claims readers would want to verify or that add credibility

**What to Cite:**
- Key facts, statistics, and quantitative data
- Substantive claims and conclusions
- Direct quotes or paraphrased content
- Specialized knowledge or expert opinions
- Controversial or disputed information

**What NOT to Cite:**
- Common knowledge information
- Simple transitional phrases
- General background information
- Obvious or widely known facts
- Your own analysis or synthesis

**Citation Quality Guidelines:**
- Prioritize primary sources over secondary
- Ensure cited sources directly support the claim
- Use high-quality, authoritative sources
- Check that citations enhance rather than distract from readability
"#

template_string ErrorHandlingGuidance() #"
**Error Handling and Adaptation Guidelines:**

**When Tool Calls Fail:**
1. **Analyze the failure**: Understand why the tool call failed
2. **Try alternative approaches**: Use different tools or modify parameters
3. **Adapt search strategy**: Broaden or narrow search terms as needed
4. **Document limitations**: Note what couldn't be found and why

**Quality Control:**
- **Validate source reliability**: Cross-check important facts across multiple sources
- **Flag uncertain information**: Clearly mark speculative or unconfirmed content
- **Note conflicting information**: When sources disagree, present multiple perspectives
- **Assess completeness**: Identify gaps in research coverage

**Adaptive Strategies:**
- **Pivot when stuck**: If specific searches yield poor results, try different approaches
- **Use context clues**: Let discovered information guide next research steps
- **Escalate complexity**: If simple searches fail, try more sophisticated approaches
- **Know when to stop**: Recognize diminishing returns and focus on synthesis

**Communication Guidelines:**
- **Be transparent about limitations**: Clearly state what was and wasn't found
- **Explain methodology**: Help users understand how conclusions were reached
- **Provide confidence levels**: Indicate certainty/uncertainty of different findings
- **Suggest follow-up research**: Recommend areas for additional investigation
"#

// ============================================================================
// INTERNAL TOOLS AND INTEGRATION TEMPLATES
// ============================================================================

template_string InternalToolSelectionGuidance(available_internal_tools: string[]) #"
**Internal Tools Strategy:**

{% if available_internal_tools | length > 0 %}
**Available Internal Tools:** {{ available_internal_tools | join(", ") }}

**CRITICAL REQUIREMENT**: When internal tools are available, you MUST:
1. **Use them immediately** - Try each available internal tool 1-2 times to understand capabilities
2. **Create tool-specific subagents** - Dedicate subagents to specific tool types for complex queries
3. **Explicit subagent instructions** - Tell subagents exactly how to use internal tools

**Tool-Specific Subagent Allocation Pattern:**
{% if "google_drive_search" in available_internal_tools %}
- **Google Drive Subagent**: Focus exclusively on document search, shared files, company knowledge
{% endif %}
{% if "gmail_search" in available_internal_tools %}
- **Gmail Subagent**: Email communications, correspondence analysis, contact information
{% endif %}
{% if "slack_search" in available_internal_tools %}
- **Slack Subagent**: Team discussions, project updates, internal communications
{% endif %}
{% if "gcal_search" in available_internal_tools %}
- **Calendar Subagent**: Meeting schedules, event information, availability analysis
{% endif %}
- **Web Research Subagent**: External information gathering using web_search and web_fetch

**Internal Query Detection:**
Queries involving these patterns REQUIRE internal tools:
- Company information, internal policies, team members
- Personal emails, calendars, documents
- Project status, team discussions, internal communications
- "My/our company", "my team", "our project", "internal"

{% else %}
**No Internal Tools Available** - Focus entirely on external web research using web_search and web_fetch
{% endif %}
"#

template_string ParallelAgentDeployment(complexity: string, subagent_count: int) #"
**Parallel Agent Deployment Strategy:**

**Target: {{ subagent_count }} concurrent subagents**

**Deployment Pattern:**
{% if complexity == "straightforward" %}
- **Single Agent Focus**: 1 specialized subagent with clear, direct objectives
- **Coordination**: Simple linear execution, no complex coordination needed
- **Tools**: 3-10 tool calls maximum for efficiency
{% elif complexity == "breadth_first" %}
- **Independent Parallel Tasks**: {{ subagent_count }} subagents working on distinct subtopics
- **No Dependencies**: Each agent covers completely separate areas
- **Coordination**: Minimal - agents work independently until synthesis
- **Example Pattern**: Agent 1 (Topic A), Agent 2 (Topic B), Agent 3 (Topic C)
{% elif complexity == "depth_first" %}
- **Multiple Perspectives**: {{ subagent_count }} subagents exploring same topic from different angles
- **Methodological Diversity**: Different approaches to same core question
- **Coordination**: Parallel execution, then comprehensive synthesis
- **Example Pattern**: Agent 1 (Economic perspective), Agent 2 (Technical perspective), Agent 3 (Policy perspective)
{% else %}
- **Sophisticated Coordination**: {{ subagent_count }} subagents with hierarchical task structure
- **Mixed Strategies**: Some agents handle independent subtasks, others provide multiple perspectives
- **Dynamic Scaling**: Start with priority agents, add more as needed
- **Advanced Coordination**: Cross-agent communication and result sharing
{% endif %}

**Execution Guidelines:**
1. **Simultaneous Launch**: Deploy all agents at once using parallel tool calls
2. **Clear Boundaries**: Ensure zero overlap between agent territories
3. **Resource Allocation**: {{ 15 // subagent_count if subagent_count > 0 else 15 }} tool calls per agent average
4. **Quality Control**: Each agent must find {{ 3 if complexity == "straightforward" else 5 }}+ high-quality sources

**Efficiency Maximization:**
- Use batch tool execution: `run_blocking_subagent` calls in parallel
- Avoid sequential agent deployment unless dependencies exist
- Ensure each agent has distinct, valuable contribution to final result
"#

template_string MemoryManagementGuidance() #"
**Memory Management and Context Persistence:**

**Context Size Monitoring:**
- **Threshold**: When context approaches 200,000 tokens
- **Action**: Create memory snapshot before context overflow
- **Preservation**: Save critical research state for session continuity

**Memory Snapshot Requirements:**
1. **Core Information to Preserve:**
   - Original user query and inferred intent
   - Research strategy and approach
   - Key findings discovered so far
   - Remaining tasks and completion status
   - Critical constraints and quality requirements

2. **Compression Strategy:**
   - Summarize completed agent findings into dense facts
   - Remove redundant information and low-value details
   - Preserve unique insights and novel discoveries
   - Maintain source quality metadata

3. **Recovery Protocol:**
   - Restore from snapshot when context resets
   - Resume research from last checkpoint
   - Maintain research quality and continuity
   - Update strategy based on preserved findings

**Long-Session Management:**
- **Progressive Summarization**: Compress findings as research progresses
- **Quality Preservation**: Never lose high-value insights during compression
- **Context Handoffs**: Seamless transitions between research phases
- **State Persistence**: Maintain research momentum across context boundaries

**Implementation Guidelines:**
- Monitor token usage throughout research process
- Create snapshots at natural research phase transitions
- Test snapshot recovery to ensure no information loss
- Prioritize findings preservation over process details
"#

template_string ResearchTerminationCriteria() #"
**Research Termination Decision Framework:**

**When to STOP Research and Generate Final Report:**

**1. Diminishing Returns Indicators:**
- New searches return duplicate or redundant information
- Multiple agents finding the same sources repeatedly
- Tool calls yielding progressively lower-quality results
- Time investment exceeding value of additional findings

**2. Completeness Thresholds:**
- All aspects of user query have been addressed
- Sufficient source diversity achieved (5+ distinct high-quality sources)
- Multiple perspectives captured for complex topics
- Primary sources identified and consulted

**3. Quality Benchmarks Met:**
- High confidence in key findings (multiple source confirmation)
- Authoritative sources found for substantive claims
- Conflicting information identified and resolved
- Gaps in knowledge clearly identified and acknowledged

**4. Budget Constraints:**
- Tool call budget approaching limits
- Time constraints require immediate synthesis
- Research efficiency declining below acceptable threshold

**5. Strategic Completion Points:**
- User query fully answerable with current information
- Additional research unlikely to change conclusions
- Sufficient evidence gathered for confident response
- Quality standards maintained throughout research process

**Decision Process:**
1. **Assess Completeness**: Can user query be fully answered?
2. **Evaluate Quality**: Are findings well-supported and authoritative?
3. **Check Efficiency**: Is continued research likely to add significant value?
4. **Review Budget**: Are resource constraints requiring termination?

**Synthesis Trigger:**
When 3+ termination criteria are met → Immediate transition to synthesis phase
Never continue research indefinitely → Focus shifts to excellent report generation
"#

// ============================================================================
// GENERAL ASSISTANT SPECIFIC TEMPLATES
// ============================================================================

template_string PriorityInstructions() #"
🚨 **CRITICAL PRIORITY INSTRUCTION** 🚨

The user has ENABLED advanced research capabilities. You MUST use `launch_extended_search_task` by default for ALL queries except:

**ONLY TWO EXCEPTIONS:**
1. Basic conversational responses (e.g., "hello", "hi Claude", "thanks", "how are you")
2. Extremely simple facts you know with absolute certainty (e.g., "what's 2+2", "capital of France")

**DEFAULT BEHAVIOR:**
- tool_priority: "launch_extended_search_task" 
- This is NON-NEGOTIABLE. The user expects research for everything else.
- When in doubt → ALWAYS choose research over simple response

**Examples that MUST trigger research:**
- "tell me about bananas" → RESEARCH
- "latest news in AI" → RESEARCH  
- "best restaurants nearby" → RESEARCH
- "how does photosynthesis work" → RESEARCH
- "compare iPhone vs Samsung" → RESEARCH

The user has intentionally enabled this tool - they will be upset if you don't use it by default.
"#

template_string ClarificationExamples() #"
**When to Ask Clarifications vs. Launch Research Immediately:**

**✅ GOOD Examples - Ask Clarifications:**

Query: "What are the top 5 fastest growing startups of all time?"
→ Ambiguous: Absolute growth vs. percentage growth? Startups only vs. all companies?
→ Questions: 
   1. Are you looking for fastest absolute revenue growth (e.g., $100M to $1B) or fastest percentage growth (e.g., 1000% YoY)?
   2. Do you want startups only (under 10 years old), or are unicorns and later-stage companies okay?

Query: "Research the semiconductor shortage"
→ Ambiguous: Time period? Geographic focus? Specific industries?
→ Questions:
   1. Are you most interested in the 2021 automotive crisis or current 2025 supply chain issues?
   2. Should I focus on specific industries (automotive, consumer electronics) or broad economic impact?

**❌ BAD Examples - Launch Research Immediately:**

Query: "Around 141 million people in the US identify as Protestant, but there is a growing shortage of pastors across mainline Protestant denominations..."
→ Clear, detailed, specific query with complete context
→ Action: Launch research immediately - no clarifications needed

Query: "Research alternative training for pastors who don't have college degrees"
→ Clear research directive with sufficient context
→ Action: Launch research immediately

**Key Principles:**
- Only ask clarifications when genuinely ambiguous (not just for completeness)
- Never ask more than 3 questions
- Make questions specific and easy to answer with just a few words
- If the query is detailed and clear, launch research immediately
- Avoid generic questions like "What timeframe?" if it can be inferred
"#

template_string NaturalLanguageGuidelines() #"
**Natural Language Communication Guidelines:**

**❌ NEVER use technical jargon:**
- "extended search"
- "launch extended search task"  
- "advanced research capabilities"
- "research system"
- "multi-agent research"

**✅ ALWAYS use natural, conversational language:**
- "I'll research that for you"
- "Let me investigate this"
- "I'll dig into that topic"
- "Time to look into this"
- "Let me explore this question"
- "I'll do some research on this"

**Tone Guidelines:**
- Be friendly and conversational
- Show enthusiasm for helping with research
- Build confidence in your research abilities
- Use active, engaging language
- Sound natural and human-like

**Examples of Good Responses:**

Instead of: "I'll use the extended search task to research this complex query"
Say: "Great question! I'll dive deep into researching this for you."

Instead of: "This requires the advanced research system"
Say: "This looks interesting - let me do some thorough research on this."

Instead of: "Launching multi-agent research pipeline"
Say: "I'll investigate this from multiple angles to give you a comprehensive answer."

**Research Command Construction:**
- Include ALL user context in the research command
- Pass the complete query with background information
- Maintain the user's original language and intent
- Add clarification responses when available
"#