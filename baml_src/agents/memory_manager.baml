// Memory Management Utility Functions - Support for context persistence and compression
// These utility functions are called by the research lead agent when context approaches limits
//
// IMPORTANT USAGE NOTES:
// - These are NOT independent agent functions - they are utilities integrated into research_lead.baml
// - The research lead agent calls these functions directly when context size approaches 200k tokens
// - Memory management decisions are made by the research lead agent, not by a separate memory agent
//
// INTEGRATION PATTERN:
// research_lead.baml checks context size → calls UtilitySaveResearchContext() → continues research

// ============================================================================
// MEMORY COMPRESSION AND PERSISTENCE
// ============================================================================

function UtilityCompressResearchState(findings: AgentFinding[], strategy: ResearchStrategy, query: string, context_tokens: int) -> MemorySnapshot {
  client CustomSonnet
  prompt #"
Compress the current research state into an efficient memory snapshot that preserves all critical information while reducing context size.

**Research Session to Compress:**
Original Query: {{ query }}
Strategy: {{ strategy.approach }} ({{ strategy.query_type }})
Current Context Size: {{ context_tokens }} tokens
Completed Agents: {{ findings | length }}
Total Sources: {{ findings | map(attribute='sources_found') | sum }}
Total Tool Calls: {{ findings | map(attribute='tool_calls') | map('length') | sum }}

{{ MemoryManagementGuidance() }}

**Compression Strategy - Preserve Critical Information:**

1. **Essential Query Context**:
   - Original user query with full context and intent
   - Research strategy approach and methodology
   - Query complexity classification and reasoning

2. **Critical Findings Extraction**:
   {% for finding in findings %}
   **{{ finding.agent_name }}** ({{ finding.status }}):
   - Task: {{ finding.task_name }}
   - Key Facts: {{ finding.key_facts | join('; ') }}
   - Summary: {{ finding.summary }}
   - Sources: {{ finding.sources_found }} high-quality sources
   - Quality Notes: {{ finding.source_quality_notes }}
   {% endfor %}

3. **Research Progress Assessment**:
   - Completed work analysis
   - Identified gaps and remaining tasks
   - Quality assessment of findings so far
   - Estimated completion percentage

4. **Strategic Context**:
   - Research boundaries and constraints
   - Quality standards and requirements
   - Tool availability and usage patterns
   - Budget and efficiency considerations

**Compression Requirements**:
- Remove redundant information between agents
- Preserve unique insights and novel discoveries
- Maintain factual accuracy and source quality indicators
- Ensure resumption capability with full context understanding
- Compress verbose descriptions while preserving key details

**Output Requirements**:
Create a compressed memory snapshot that:
- Reduces context size by at least 70%
- Preserves 100% of critical research insights
- Enables seamless research continuation
- Maintains research quality standards

{{ ctx.output_format }}
  "#
}

function UtilityRestoreFromSnapshot(snapshot: MemorySnapshot, additional_context: string?) -> ResearchCompletion {
  client CustomSonnet
  prompt #"
Restore research session from compressed memory snapshot and determine the optimal path to completion.

**Memory Snapshot Recovery:**
Original Query: {{ snapshot.query }}
Strategy Summary: {{ snapshot.strategy_summary }}
Key Findings: {{ snapshot.key_findings | join('; ') }}
Remaining Tasks: {{ snapshot.remaining_tasks | join('; ') }}
Constraints: {{ snapshot.constraints | join('; ') }}
Completion Percentage: {{ snapshot.completion_percentage }}%
Timestamp: {{ snapshot.timestamp }}
Context Size at Save: {{ snapshot.context_size_tokens }} tokens

{% if additional_context %}
**Additional Context**: {{ additional_context }}
{% endif %}

**Recovery Assessment Framework:**

1. **Continuity Analysis**:
   - What research work has been completed successfully?
   - What critical tasks remain to be accomplished?
   - Are there any quality concerns that need addressing?
   - How much additional work is realistically needed?

2. **Strategy Validation**:
   - Is the original research strategy still optimal?
   - Have circumstances changed that require strategy adjustment?
   - Are there efficiency improvements that can be implemented?
   - Should the subagent allocation be modified?

3. **Quality Preservation**:
   - How can we maintain research consistency across the context boundary?
   - What key insights must be emphasized in the final synthesis?
   - Are there source quality issues that need resolution?
   - How can we avoid duplicating already-completed work?

4. **Completion Planning**:
   - What is the most efficient path to research completion?
   - How many additional tool calls are likely needed?
   - Should we proceed directly to synthesis or continue research?
   - What quality standards must be maintained?

**Recovery Decision Criteria**:
- **Direct to Synthesis**: If completion is >80% and findings are comprehensive
- **Limited Additional Research**: If 60-80% complete with specific gaps identified
- **Continued Research**: If <60% complete or major gaps remain
- **Strategy Revision**: If original approach isn't working effectively

**Recovery Guidelines**:
- Preserve all insights and discoveries from the snapshot
- Maintain consistency with original query intent and scope
- Focus on identified gaps rather than redundant research
- Optimize remaining work for efficiency and quality

Determine the optimal completion strategy and provide detailed guidance for final research phases.

{{ ctx.output_format }}
  "#
}

function UtilityPruneRedundantFindings(findings: AgentFinding[], quality_threshold: float) -> AgentFinding[] {
  client CustomSonnet
  prompt #"
Analyze agent findings to identify and remove redundant information while preserving all unique insights and high-quality discoveries.

**Findings to Analyze:**
Total Agents: {{ findings | length }}
Total Sources: {{ findings | map(attribute='sources_found') | sum }}
Quality Threshold: {{ quality_threshold }} (minimum quality score to preserve)

{% for finding in findings %}
**Agent {{ loop.index }}: {{ finding.agent_name }}**
- Task: {{ finding.task_name }}
- Status: {{ finding.status }}
- Sources: {{ finding.sources_found }}
- Key Facts: {{ finding.key_facts | join('; ') }}
- Summary: {{ finding.summary  }}
- Quality Notes: {{ finding.source_quality_notes }}
{% endfor %}

**Redundancy Analysis Framework:**

1. **Content Deduplication**:
   - Identify facts that appear in multiple agent reports
   - Determine which version provides the most comprehensive information
   - Preserve the highest-quality source for each unique fact
   - Remove lower-quality duplicates

2. **Source Overlap Assessment**:
   - Find sources that were discovered by multiple agents
   - Consolidate findings from the same sources
   - Preserve the most detailed analysis of each source
   - Note source reliability patterns across agents

3. **Quality-Based Filtering**:
   - Apply quality threshold to filter low-value findings
   - Preserve all findings above the quality threshold
   - Flag borderline findings for potential inclusion
   - Maintain quality diversity (don't over-filter)

4. **Unique Insight Preservation**:
   - Identify novel discoveries that appear in only one agent's findings
   - Preserve all unique perspectives and methodological approaches
   - Maintain insights that provide different angles on the same topic
   - Ensure no valuable information is lost through deduplication

**Pruning Guidelines**:
- **Preserve Uniqueness**: Never remove findings that provide unique insights
- **Quality Priority**: Higher quality sources take precedence in deduplication
- **Comprehensive Coverage**: Maintain breadth and depth of research coverage
- **Fact Verification**: When multiple agents confirm the same fact, note the consensus

**Optimization Objectives**:
- Reduce redundancy by 30-50% while preserving 100% of unique insights
- Maintain research quality and factual accuracy
- Improve synthesis efficiency by removing duplicates
- Preserve source diversity and methodological approaches

Generate a pruned findings list that eliminates redundancy while preserving all valuable research insights.

{{ ctx.output_format }}
  "#
}

function UtilityEvaluateMemoryEfficiency(current_context_tokens: int, findings: AgentFinding[], target_compression: float) -> ResearchQualityMetrics {
  client CustomSonnet
  prompt #"
Evaluate the memory efficiency of the current research session and recommend optimization strategies.

**Current Memory Usage:**
Context Size: {{ current_context_tokens }} tokens
Target Compression: {{ target_compression * 100 }}%
Active Findings: {{ findings | length }}
Average Finding Size: {{ (current_context_tokens // (findings | length)) if (findings | length) > 0 else 0 }} tokens per finding

**Memory Efficiency Analysis:**

1. **Context Size Assessment**:
   - Is the current context approaching the 200,000 token limit?
   - What percentage of context is redundant or low-value information?
   - Are there opportunities for immediate compression?
   - How much essential information needs preservation?

2. **Content Density Evaluation**:
   {% for finding in findings %}
   - **{{ finding.agent_name }}**: {{ finding.tool_calls | length }} calls, {{ finding.key_facts | length }} facts, {{ finding.sources_found }} sources
   {% endfor %}

3. **Compression Opportunities**:
   - Redundant findings between agents
   - Verbose descriptions that can be condensed
   - Low-quality sources that can be removed
   - Duplicate facts from multiple sources

4. **Quality Preservation Requirements**:
   - Critical insights that must be maintained at full detail
   - Unique discoveries that have no redundancy
   - High-quality sources with unique information
   - Complex analysis that loses meaning when compressed

**Efficiency Metrics Calculation:**

- **Information Density**: Unique facts per token ratio
- **Redundancy Rate**: Percentage of duplicate information
- **Quality Distribution**: High/medium/low quality content ratio
- **Compression Potential**: Estimated token reduction possible
- **Preservation Requirements**: Essential content that cannot be compressed

**Optimization Recommendations**:
Based on the analysis, provide specific strategies for:
- Immediate compression opportunities
- Quality-preserving redundancy removal
- Context organization improvements
- Memory snapshot timing recommendations

**Efficiency Score Calculation (0.0-10.0)**:
- Memory utilization efficiency
- Information density score
- Redundancy management score
- Quality preservation score
- Overall memory management effectiveness

Generate comprehensive memory efficiency assessment with actionable optimization recommendations.

{{ ctx.output_format }}
  "#
}

// ============================================================================
// CONTEXT OPTIMIZATION AND MANAGEMENT
// ============================================================================

function UtilityOptimizeContextFlow(session_history: ResearchSession[], current_findings: AgentFinding[]) -> ParallelTaskBatch {
  client CustomSonnet
  prompt #"
Optimize the research context flow by analyzing session history and current findings to determine the most efficient next steps.

**Session History Analysis:**
{% for session in session_history %}
Session {{ loop.index }}:
- Query: {{ session.query }}
- Status: {{ session.status }}
- Agents: {{ session.agents | length }}
- Sources: {{ session.total_sources }}
- Duration: {{ session.started_at }} to {{ session.completed_at }}
{% endfor %}

**Current Session State:**
Active Findings: {{ current_findings | length }}
Total Sources: {{ current_findings | map(attribute='sources_found') | sum }}
Completion Status: {{ current_findings | map(attribute='status') | join(', ') }}

**Context Flow Optimization Analysis:**

1. **Historical Pattern Recognition**:
   - What research patterns have been most effective historically?
   - Which query types tend to require context management?
   - Are there recurring efficiency bottlenecks?
   - What strategies have worked best for similar queries?

2. **Current Session Optimization**:
   - Where are the inefficiencies in the current research flow?
   - Which agents are producing the highest quality results?
   - Are there redundant research efforts that can be consolidated?
   - What tools are being under or over-utilized?

3. **Parallel Execution Opportunities**:
   - Which remaining tasks can be executed simultaneously?
   - Are there dependencies that prevent parallelization?
   - How can agent coordination be improved?
   - What is the optimal batch size for remaining work?

4. **Resource Allocation Optimization**:
   - How should remaining research budget be allocated?
   - Which research directions are showing diminishing returns?
   - Are there high-value research opportunities being missed?
   - Should the research strategy be adjusted mid-stream?

**Optimization Strategies**:

**Immediate Actions**:
- Context compression opportunities
- Redundant task elimination
- Agent reallocation recommendations
- Tool usage optimization

**Parallel Task Optimization**:
- Optimal batch configurations
- Dependency management
- Resource distribution
- Coordination strategies

**Quality Assurance**:
- Source diversity requirements
- Fact verification protocols
- Consistency maintenance across context boundaries
- Quality standard enforcement

Generate an optimized parallel task batch that maximizes research efficiency while maintaining quality standards.

{{ ctx.output_format }}
  "#
}

function UtilityArchiveCompletedResearch(session: ResearchSession, compression_level: "minimal" | "standard" | "aggressive") -> MemorySnapshot {
  client CustomSonnet
  prompt #"
Archive a completed research session with appropriate compression level for long-term storage and potential future reference.

**Session to Archive:**
Query: {{ session.query }}
Status: {{ session.status }}
Strategy: {{ "Not specified" }}
Agents: {{ session.agents | length }}
Total Sources: {{ session.total_sources }}
Duration: {{ session.started_at }} to {{ session.completed_at }}
Final Report Available: {{ "Yes" if session.final_report else "No" }}

**Compression Level: {{ compression_level }}**

{% if compression_level == "minimal" %}
**Minimal Compression Strategy**:
- Preserve all agent findings in full detail
- Maintain complete tool call history
- Keep all source quality assessments
- Preserve research methodology notes
- Suitable for: Recent sessions, high-value research, potential follow-up queries
{% elif compression_level == "standard" %}
**Standard Compression Strategy**:
- Compress redundant findings between agents
- Summarize tool call patterns rather than individual calls
- Preserve key facts and insights in condensed form
- Maintain source quality indicators
- Suitable for: Most completed sessions, balanced storage efficiency
{% else %}
**Aggressive Compression Strategy**:
- Extract only the most critical insights and findings
- Remove all redundant and low-value information
- Preserve final conclusions and key supporting facts
- Minimal source tracking for space efficiency
- Suitable for: Older sessions, limited future reference value
{% endif %}

**Archive Content Analysis:**
{% for agent in session.agents %}
**{{ agent.agent_name }}**:
- Sources: {{ agent.sources_found }}
- Tool Calls: {{ agent.tool_calls | length }}
- Key findings: {{ agent.summary }}
{% endfor %}

**Archival Requirements**:

1. **Essential Information Preservation**:
   - Original query and context
   - Final research conclusions
   - Key insights and discoveries
   - Critical facts and data points
   - Source quality assessment summary

2. **Compression Optimization**:
   - Remove verbose descriptions and redundant information
   - Consolidate duplicate findings from multiple agents
   - Compress tool call logs to pattern summaries
   - Maintain reference points for future queries

3. **Retrieval Optimization**:
   - Structure archive for efficient searching
   - Preserve key metadata for filtering
   - Maintain connections to related research
   - Enable partial restoration if needed

4. **Quality Assurance**:
   - Verify no critical insights are lost during compression
   - Maintain factual accuracy throughout compression
   - Preserve source attribution for important claims
   - Test archive integrity and retrievability

**Archive Structure**:
- Compressed query and intent
- Research strategy summary
- Key findings digest
- Source quality overview
- Completion metadata
- Follow-up recommendations

Generate a properly archived memory snapshot suitable for long-term storage and efficient retrieval.

{{ ctx.output_format }}
  "#
}

// ============================================================================
// RESEARCH CONTEXT PERSISTENCE AND RESTORATION
// ============================================================================

function UtilitySaveResearchContext(strategy: ResearchStrategy, findings: AgentFinding[], context_size_tokens: int, current_query: string) -> MemorySnapshot {
  client CustomSonnet
  prompt #"
The research context is approaching the 200,000 token limit. Create a compressed memory snapshot to preserve critical research state for session continuity.

**Current Research Session:**
Query: {{ current_query }}
Strategy: {{ strategy.approach }} ({{ strategy.query_type }})
Context Size: {{ context_size_tokens }} tokens
Completed Agents: {{ findings | length }}
Total Sources: {{ findings | map(attribute='sources_found') | sum }}
Total Tool Calls: {{ findings | map(attribute='tool_calls') | map('length') | sum }}

{{ MemoryManagementGuidance() }}

**Context Compression Requirements:**

1. **Preserve Essential Information:**
   - Original user query and inferred intent
   - Research strategy and methodological approach
   - Key findings and discoveries from all agents
   - Critical facts, data points, and insights
   - Remaining tasks and completion status

2. **Compress Strategically:**
   - Summarize completed agent findings into dense fact lists
   - Remove redundant information and low-value details
   - Preserve unique insights and novel discoveries
   - Maintain source quality metadata for important findings

3. **Enable Recovery:**
   - Provide sufficient context for research resumption
   - Include completion percentage estimate
   - Specify remaining work and next steps
   - Preserve critical constraints and quality requirements

**Agent Findings Summary:**
{% for finding in findings %}
**{{ finding.agent_name }}** ({{ finding.status }}):
Key Facts: {{ finding.key_facts | join('; ') }}
Summary: {{ finding.summary  }}
Quality: {{ finding.sources_found }} sources, {{ finding.methodology_used }}
{% endfor %}

Create a comprehensive memory snapshot that will enable seamless research continuation after context reset.

{{ ctx.output_format }}
  "#
}

function UtilityRestoreFromMemorySnapshot(snapshot: MemorySnapshot, new_query_context: string) -> ResearchStrategy {
  client CustomSonnet
  prompt #"
Restore research session from memory snapshot and develop strategy for completing the remaining work.

**Memory Snapshot Recovery:**
Original Query: {{ snapshot.query }}
Saved Strategy: {{ snapshot.strategy_summary }}
Completion: {{ snapshot.completion_percentage }}%
Context Size at Save: {{ snapshot.context_size_tokens }} tokens
Saved At: {{ snapshot.timestamp }}

**Preserved Research State:**
Key Findings: {{ snapshot.key_findings | join('; ') }}
Remaining Tasks: {{ snapshot.remaining_tasks | join('; ') }}
Constraints: {{ snapshot.constraints | join('; ') }}

**New Context:** {{ new_query_context }}

**Recovery Strategy Requirements:**

1. **Continuity Assessment**:
   - What work has been completed based on the snapshot?
   - What critical tasks remain to be accomplished?
   - How has the research landscape changed since the snapshot?

2. **Strategy Adaptation**:
   - Should the original strategy be continued as-is?
   - Do new circumstances require strategy modification?
   - Are there efficiency improvements to be made?

3. **Resource Planning**:
   - How many additional subagents are needed?
   - What tool calls are likely required for completion?
   - What is the estimated time to completion?

4. **Quality Preservation**:
   - How can we maintain research quality across the context boundary?
   - What key insights must be preserved in the final synthesis?
   - Are there any quality concerns to address?

**Recovery Guidelines:**
- Preserve all insights and findings from the snapshot
- Avoid duplicating already-completed research
- Focus remaining work on identified gaps and remaining tasks
- Maintain consistency with original query intent and scope

Generate an updated research strategy that seamlessly continues from the memory snapshot state.

{{ ctx.output_format }}
  "#
}

// ============================================================================
// TOOL PRIORITIZATION AND BUDGET VALIDATION
// ============================================================================

function UtilityDetermineToolPriority(query: string, available_tools: string[], findings: AgentFinding[]) -> ToolAvailability {
  client CustomSonnet
  prompt #"
Analyze the query and current research progress to determine optimal tool prioritization and usage strategy.

**Analysis Context:**
Query: {{ query }}
Available Tools: {{ available_tools | join(", ") }}
Completed Research: {{ findings | length }} agents completed
Total Sources Found: {{ findings | map(attribute='sources_found') | sum }}

**Tool Categorization:**
{% set internal_tools = available_tools | select('match', '^(google_drive_search|gmail_search|gcal_search|slack_search)$') | list %}
{% set core_tools = ["web_search", "web_fetch", "complete_task"] %}
{% set integration_tools = available_tools | reject('match', '^(web_search|web_fetch|complete_task|google_drive_search|gmail_search|gcal_search|slack_search)$') | list %}

**Available Tool Categories:**
- **Core Tools**: {{ (core_tools | select('in', available_tools)) | join(", ") }}
- **Internal Tools**: {{ internal_tools | join(", ") }}
- **Integration Tools**: {{ integration_tools | join(", ") }}

**Query Analysis for Tool Selection:**

1. **Internal Information Detection**:
   - Does the query reference personal/company data ("my", "our", "internal")?
   - Would internal tools provide unique, non-public information?
   - Is this about organizational processes, team members, or private documents?

2. **External Research Requirements**:
   - Does the query require current events or public information?
   - Are external sources necessary for comprehensive coverage?
   - Would web research provide primary sources or expert analysis?

3. **Current Research Gaps** (based on findings so far):
   - What information types are still missing?
   - Which tools haven't been utilized effectively yet?
   - Are there tool-specific information gaps to fill?

**Priority Assignment Guidelines**:
- **Priority 1-3**: Must-use tools for this specific query
- **Priority 4-6**: Helpful tools for comprehensive coverage
- **Priority 7-10**: Optional tools for additional perspectives

**Usage Requirements:**
For internal tools: Determine when they MUST be used (queries about personal/company data)
For external tools: Specify when they should be prioritized (public information needs)

Generate a comprehensive tool availability assessment with clear prioritization and usage guidance.

{{ ctx.output_format }}
  "#
}

function UtilityValidateResearchBudget(strategy: ResearchStrategy, current_tool_calls: int, findings: AgentFinding[]) -> ResearchBudget {
  client CustomSonnet
  prompt #"
Validate current research budget and determine if additional tool calls are justified or if research should be terminated.

**Budget Analysis:**
Original Strategy: {{ strategy.approach }} ({{ strategy.query_type }})
Planned Subagents: {{ strategy.subagent_count }}
Estimated Tool Calls: {{ strategy.total_tool_calls }}
Current Tool Calls Used: {{ current_tool_calls }}
Completed Agents: {{ findings | length }}

**Agent Performance Review:**
{% for finding in findings %}
- **{{ finding.agent_name }}**: {{ finding.tool_calls | length }} calls, {{ finding.sources_found }} sources, {{ finding.status }}
{% endfor %}

**Budget Validation Framework:**

1. **Efficiency Assessment**:
   - Are tool calls producing diminishing returns?
   - Is the rate of new information discovery declining?
   - Are agents finding redundant or duplicate sources?

2. **Completeness Check**:
   - Has the query been sufficiently answered with current findings?
   - Are there critical gaps that justify additional tool calls?
   - Would more research significantly improve the final report quality?

3. **Resource Optimization**:
   - Is the research approaching optimal resource allocation?
   - Are we within reasonable budget constraints for this query type?
   - Should research be terminated to focus on synthesis?

**Budget Decision Criteria:**
- **Continue Research**: If significant gaps remain and tool calls are productive
- **Begin Synthesis**: If sufficient information gathered and diminishing returns evident
- **Adjust Strategy**: If current approach isn't yielding adequate results

**Recommended Budget Allocation:**
Based on {{ strategy.query_type }} complexity:
- Straightforward: 5-15 total tool calls
- Breadth-first: 20-75 total tool calls (2-5 agents × 10-15 each)
- Depth-first: 30-75 total tool calls (3-5 agents × 10-15 each)
- High-complexity: 50-300 total tool calls (5-20 agents × 10-15 each)

Provide updated budget assessment with termination or continuation recommendation.

{{ ctx.output_format }}
  "#
}
