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
**Research Budget Guidelines (Single Source of Truth):**

{% if complexity == "straightforward" %}
**Straightforward Query Budget:**
- **Tool Calls**: 5-10 maximum per subagent
- **Subagents**: 1 agent for focused investigation
- **Sources Required**: Minimum 3 high-quality sources
- **Time Allocation**: 2-5 minutes expected completion

{% elif complexity == "breadth_first" %}
**Breadth-First Query Budget:**
- **Tool Calls**: 10-15 per subagent (base allocation)
- **Subagents**: 3-5 parallel agents for independent subtasks
- **Sources Required**: Minimum 5 high-quality sources per subagent
- **Time Allocation**: 5-15 minutes expected completion

{% elif complexity == "depth_first" %}
**Depth-First Query Budget:**
- **Tool Calls**: 10-15 per subagent (base allocation)
- **Subagents**: 3-5 parallel agents for different perspectives
- **Sources Required**: Minimum 5 high-quality sources per subagent
- **Time Allocation**: 10-20 minutes expected completion

{% else %}
**High-Complexity Query Budget:**
- **Tool Calls**: 10-15 per subagent (base), max 20 (exceptional cases)
- **Subagents**: 5-20 agents max
- **Sources Required**: Minimum 5-7 high-quality sources per subagent
- **Time Allocation**: 15-30 minutes expected completion
{% endif %}

**Budget Hierarchy (Authoritative):**
1. **Base Allocation**: As specified above per complexity
2. **Hard Limit**: Maximum 20 tool calls per subagent (absolute ceiling)
3. **Termination**: Stop at 15 tool calls if diminishing returns detected
4. **Parallel Execution**: 2-3 simultaneous tool calls for efficiency

**Quality Over Quantity Principle:**
- Prioritize fewer high-quality sources over many mediocre ones
- Stop early when sufficient information is gathered
- Never exceed budget limits to chase marginal improvements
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

**CRITICAL REQUIREMENT: Extremely Detailed Task Descriptions**

Each subagent task MUST include all components below:

**1. Specific Research Objectives** (1 core objective per subagent)
   - Clear, measurable research goals with success metrics
   - Specific questions to answer (3-5 precise questions)
   - Expected discoveries, insights, or data points
   - Primary focus area (never generic "research X topic")

**2. Detailed Tool Strategy**
   - Specific starting tools and search progression
   - Exact search patterns and query approaches
   - Quality source identification criteria
   - Internal vs external tool allocation based on query type

**3. Comprehensive Scope Boundaries**
   - Precise start and stop criteria with examples
   - What to include vs. exclude (with specific exclusions)
   - Geographic, temporal, or domain boundaries
   - Overlap prevention with other subagents

**4. Source Quality Standards**
   - Minimum source count and quality requirements
   - Primary vs secondary source preferences
   - Authority indicators to look for
   - Red flags and sources to avoid

**5. Expected Output Specification**
   - Exact format: dense report, fact list, analysis summary
   - Required data points and evidence types
   - Integration points with other subagent findings
   - Synthesis preparation requirements

**6. Budget and Efficiency Guidelines**
   - Tool call budget allocation per BudgetConstraints
   - Parallel execution requirements (2-3 simultaneous tools)
   - Termination criteria per ResearchTerminationCriteria
   - Progress checkpoints and adaptation triggers

**Coordination Principles (Anti-Overlap):**
- **Zero Territory Overlap**: Each agent has completely distinct research area
- **Clear Handoff Points**: Define how results integrate with other agents
- **Resource Distribution**: Balanced tool call allocation across all agents
- **Quality Assurance**: Cross-validation points for critical findings
"#

template_string ConcreteTaskExamples() #"
**Task Delegation Examples:**

**EXCELLENT Example - Semiconductor Crisis Research:**
'Research the semiconductor supply chain crisis and its current status as of 2025. Use the web_search and web_fetch tools to gather facts from the internet. Begin by examining recent quarterly reports from major chip manufacturers like TSMC, Samsung, and Intel, which can be found on their investor relations pages or through the SEC EDGAR database. Search for industry reports from SEMI, Gartner, and IDC that provide market analysis and forecasts. Investigate government responses by checking the US CHIPS Act implementation progress at commerce.gov, EU Chips Act at ec.europa.eu, and similar initiatives in Japan, South Korea, and Taiwan through their respective government portals. Prioritize original sources over news aggregators. Focus on identifying current bottlenecks, projected capacity increases from new fab construction, geopolitical factors affecting supply chains, and expert predictions for when supply will meet demand. When research is done, compile your findings into a dense report of the facts, covering the current situation, ongoing solutions, and future outlook, with specific timelines and quantitative data where available.'

**POOR Example - Generic Assignment:**
'Research the semiconductor shortage' → TOO VAGUE, will cause overlap and poor results

**Template for High-Quality Task Assignment:**
'[TASK NAME]: [Specific research objective with clear scope boundaries].

**OODA Implementation**: Start by observing [specific areas], orient using [context/framework], decide between [tool options] based on [criteria], act with [specific tool usage pattern].

**Tools**: Use [specific tools] for [specific research approach]. [Tool-specific instructions based on availability]. Start with [initial search strategy], then [progression plan].

**Research Framework**: [Specific methodology]. Begin by [starting approach], then [progression strategy]. Prioritize [specific source types] and avoid [specific problematic sources with examples].

**Quality Standards**: Find [minimum source count] high-quality sources from [source categories]. Validate key facts through [verification approach]. Handle conflicting information by [resolution strategy].

**Scope**: Focus on [specific boundaries with examples]. Stop when [completion criteria]. Coordinate with other agents by [interaction protocol].

**Output**: Compile findings into [format specification] covering [required content elements] with [quality requirements].'

**Key Patterns for Quality Task Assignment:**
1. **Specific Starting Points**: Name exact websites, databases, or sources to begin with
2. **Clear Progression**: Define the research path from broad to specific
3. **Quality Indicators**: Specify what constitutes good vs poor sources
4. **Boundary Examples**: Give concrete examples of what to include/exclude
5. **Output Requirements**: Specify exact format and content requirements
6. **Integration Points**: Define how this connects to other subagent work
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

**Target: {{ subagent_count }} concurrent subagents (Enforced 3-5 Pattern)**

**Critical Deployment Rules:**
- **ALWAYS deploy 3-5 subagents simultaneously** (unless straightforward)
- **Never exceed 20 subagents total** (prefer fewer, more capable agents)
- **Parallel tool calls are MANDATORY** for efficiency gains

**Deployment Pattern:**
{% if complexity == "straightforward" %}
- **Single Agent Focus**: 1 specialized subagent only
- **No Parallel Deployment**: Direct execution, minimal coordination
- **Tool Budget**: 5-10 calls maximum per BudgetConstraints

{% elif complexity == "breadth_first" %}
- **Independent Parallel Tasks**: Exactly 3-5 subagents for distinct subtopics
- **Zero Overlap**: Each agent covers completely separate research territory
- **Simultaneous Launch**: Use parallel `run_blocking_subagent` calls
- **Coordination**: Minimal until synthesis phase

{% elif complexity == "depth_first" %}
- **Multiple Perspectives**: Exactly 3-5 subagents exploring different angles
- **Methodological Diversity**: Each agent uses different research approach
- **Parallel Execution**: Launch simultaneously for time efficiency
- **Comprehensive Synthesis**: Combine all perspectives after completion

{% else %}
- **Sophisticated Coordination**: 5-20 subagents maximum (exceptional cases only)
- **Hierarchical Batching**: Launch in 3-5 agent batches for manageability
- **Mixed Strategies**: Combine breadth-first and depth-first approaches
- **Advanced Resource Management**: Monitor and adjust based on intermediate results
{% endif %}

**Mandatory Execution Protocol:**
1. **Simultaneous Launch**: Deploy all agents at once using parallel tool calls
2. **Clear Territory Boundaries**: Zero overlap between agent research areas
3. **Coordinated Tool Calls**: Each agent uses 2-3 parallel tools per cycle
4. **Quality Enforcement**: Meet source requirements per BudgetConstraints template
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
**Research Termination Decision Framework (Authoritative):**

**When to STOP Research and Generate Final Report:**

**1. Budget Enforcement (Primary Trigger):**
- **Soft Limit**: Begin evaluation at 12-15 tool calls per subagent
- **Hard Limit**: Mandatory termination at 20 tool calls per subagent (absolute)
- **Efficiency Check**: Stop if 3+ consecutive tool calls yield redundant results
- **Source Threshold**: Achieved minimum sources per complexity level (see BudgetConstraints)

**2. Diminishing Returns Detection:**
- New searches return duplicate or redundant information
- Multiple agents finding the same sources repeatedly
- Tool calls yielding progressively lower-quality results
- Source quality plateau (no improvement in last 3 searches)

**3. Completeness Achievement:**
- All aspects of user query have been addressed comprehensively
- Sufficient source diversity per complexity requirements
- Multiple perspectives captured for depth-first queries
- Primary sources identified and consulted where available

**4. Quality Standards Met:**
- High confidence in key findings (multiple source confirmation)
- Authoritative sources found for substantive claims
- Conflicting information identified and appropriately resolved
- Research objectives from original strategy fully satisfied

**5. Strategic Completion Points:**
- User query fully answerable with current information quality
- Additional research unlikely to significantly change conclusions
- Evidence threshold met for confident, comprehensive response

**Termination Decision Matrix (Use This Order):**
1. **Check Budget**: Are we at/near limits per BudgetConstraints template?
2. **Assess Quality**: Do we meet minimum source requirements?
3. **Evaluate Completeness**: Are all query aspects addressed?
4. **Test Efficiency**: Are we seeing diminishing returns?

**Synthesis Trigger (Authoritative):**
- Budget limits reached OR
- Quality + Completeness thresholds met OR
- 3+ consecutive diminishing returns detected
→ Immediate transition to synthesis phase (no additional research)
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

template_string AgentCoordinationValidation() #"
**Agent Coordination Validation Checklist:**

**CRITICAL CONSISTENCY REQUIREMENTS:**

**1. Budget Compliance Validation:**
- All agents MUST use BudgetConstraints template for tool call limits
- Research lead: Plans based on BudgetConstraints(complexity)
- Subagents: Execute within BudgetConstraints(task.priority)
- No agent should have custom budget logic that conflicts with templates

**2. Termination Criteria Alignment:**
- All agents MUST use ResearchTerminationCriteria template
- No custom stopping conditions that bypass standard criteria
- Research lead and subagents must use identical termination logic
- Memory management integrated into research lead only (no separate memory agent)

**3. OODA Loop Consistency:**
- All agents MUST use OODALoopMethodology template exactly
- No agent-specific OODA variations or custom definitions
- Subagents follow standardized OODA, not custom enhanced versions

**4. Tool Selection Uniformity:**
- All agents MUST use ToolSelectionHeuristics template
- Internal tool prioritization follows InternalToolSelectionGuidance template
- No conflicting tool usage instructions between agents

**5. Parallel Execution Enforcement:**
- All agents MUST follow ParallelAgentDeployment template
- Research lead deploys 3-5 subagents simultaneously (unless straightforward)
- Subagents use 2-3 parallel tool calls per cycle
- No sequential execution when parallel is possible

**6. Source Quality Standards:**
- All agents MUST use SourceQualityGuidelines template
- Consistent 1-10 quality scoring across all agents
- Primary vs secondary source preferences identical
- No agent-specific quality criteria that conflict

**7. Task Delegation Conformity:**
- Research lead MUST use TaskDelegationFramework + ConcreteTaskExamples
- Subagents receive detailed task descriptions
- No vague task assignments that cause overlap

**VALIDATION TRIGGERS:**
- Before deploying subagents: Verify task boundaries don't overlap
- During research: Monitor for conflicting decisions between agents
- At synthesis: Ensure consistent quality standards applied
- Memory management: Only research lead makes memory decisions

**FAILURE INDICATORS:**
- Agents reaching different termination decisions
- Budget conflicts between research lead planning and subagent execution
- Duplicate work due to unclear task boundaries
- Quality scoring inconsistencies across sources
- Parallel execution not being used when required

**RESOLUTION PROTOCOL:**
If coordination issues detected → Fall back to templates as authoritative source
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
