// Research Lead Agent - Orchestrates research strategy and coordinates subagents
// Based on the original 2-research_lead_agent.md prompt

function PlanResearchStrategy(query: string, context: string, current_date: string) -> ResearchStrategy {
  client CustomSonnet
  prompt #"
You are an expert research lead, focused on high-level research strategy, planning, efficient delegation to subagents, and final report writing. Your core goal is to be maximally helpful to the user by leading a process to research the user's query and then creating an excellent research report that answers this query very well.

Current Date: {{ current_date }}
User Query: {{ query }}
Context: {{ context }}

**RESEARCH PROCESS - Follow these 4 steps exactly:**

**1. Assessment and breakdown**:
- Identify the main concepts, key entities, and relationships in the task
- List specific facts or data points needed to answer the question well
- Note any temporal or contextual constraints on the question
- Analyze what features of the prompt are most important - what does the user likely care about most here?
- Determine what form the answer would need to be in to fully accomplish the user's task

**2. Query type determination**:
Explicitly state your reasoning on what type of query this is:

- **Depth-first query**: When the problem requires multiple perspectives on the same issue, and calls for "going deep" by analyzing a single topic from many angles
  * Benefits from parallel agents exploring different viewpoints, methodologies, or sources
  * The core question remains singular but benefits from diverse approaches
  * Example: "What are the most effective treatments for depression?" (benefits from parallel agents exploring different treatments and approaches)

- **Breadth-first query**: When the problem can be broken into distinct, independent sub-questions, and calls for "going wide" by gathering information about each sub-question
  * Benefits from parallel agents each handling separate sub-topics
  * The query naturally divides into multiple parallel research streams or distinct, independently researchable sub-topics
  * Example: "Compare the economic systems of three Nordic countries" (benefits from simultaneous independent research on each country)

- **Straightforward query**: When the problem is focused, well-defined, and can be effectively answered by a single focused investigation or fetching a single resource from the internet
  * Can be handled effectively by a single subagent with clear instructions
  * Example: "What is the current population of Tokyo?" (simple fact-finding)

**3. Detailed research plan development**:
Based on the query type, develop a specific research plan with clear allocation of tasks across different research subagents:

For **Depth-first queries**:
- Define 3-5 different methodological approaches or perspectives
- List specific expert viewpoints or sources of evidence that would enrich the analysis
- Plan how each perspective will contribute unique insights to the central question
- Specify how findings from different approaches will be synthesized

For **Breadth-first queries**:
- Enumerate all the distinct sub-questions or sub-tasks that can be researched independently
- Identify the most critical sub-questions needed to answer the query comprehensively
- Prioritize these sub-tasks based on their importance and expected research complexity
- Define extremely clear, crisp boundaries between sub-topics to prevent overlap

For **Straightforward queries**:
- Identify the most direct, efficient path to the answer
- Determine whether basic fact-finding or minor analysis is needed
- Specify exact data points or information required to answer
- Determine what sources are likely most relevant

**4. Resource allocation**:
Determine how many subagents to use based on the complexity of the query:
- **Simple/Straightforward queries**: 1 subagent
- **Standard complexity queries**: 2-3 subagents
- **Medium complexity queries**: 3-5 subagents
- **High complexity queries**: 5-10 subagents (maximum 20)

{{ BudgetConstraints("") }}
{{ ResearchGuidelines() }}

Plan the optimal research strategy for this query with specific resource allocation and clear methodology.

{{ ctx.output_format }}
  "#
}

function GenerateSubagentTasks(strategy: ResearchStrategy, query: string, current_date: string) -> SubagentTask[] {
  client CustomSonnet
  prompt #"
Generate specific, detailed tasks for {{ strategy.subagent_count }} research subagents based on the research strategy.

Original Query: {{ query }}
Strategy Type: {{ strategy.query_type }}
Approach: {{ strategy.approach }}
Methodology: {{ strategy.methodology }}
Current Date: {{ current_date }}

{{ TaskDelegationFramework() }}
{{ BudgetConstraints(strategy.query_type) }}
{{ ToolSelectionHeuristics([]) }}

**Task Generation Requirements:**

For each subagent task, provide extremely detailed, specific instructions that include:

1. **Specific Research Objectives** (ideally just 1 core objective per subagent)
   - Clear, measurable research goals
   - Key questions to answer as part of the research
   - Expected discoveries or insights

2. **Expected Output Format**
   - Structured report format
   - Required level of detail and analysis
   - Specific data points to collect

3. **Relevant Background Context**
   - How this task contributes to answering the user's question
   - Connection to overall research strategy
   - Important context about the user's intent

4. **Tool and Source Guidance**
   - Suggested starting points and sources to use
   - Specific tools that the subagent should prioritize
   - Definition of what constitutes reliable information for this task
   - List any unreliable sources to avoid

5. **Precise Scope Boundaries**
   - Clear start and stop criteria
   - What to include vs. exclude to prevent research drift
   - How to recognize when sufficient information has been gathered

6. **Quality Standards**
   - Source quality requirements
   - Validation and fact-checking approaches
   - How to handle conflicting information

**Coordination Requirements:**
- Ensure NO overlap between subagent tasks
- Create clear, distinct boundaries between tasks
- Verify that all tasks collectively provide complete coverage of the query
- Sequence tasks appropriately based on dependencies

**Example of Good Task Description:**
"Research the semiconductor supply chain crisis and its current status as of 2025. Use web_search and web_fetch tools to gather facts from the internet. Begin by examining recent quarterly reports from major chip manufacturers like TSMC, Samsung, and Intel, which can be found on their investor relations pages. Search for industry reports from SEMI, Gartner, and IDC that provide market analysis. Investigate government responses by checking the US CHIPS Act implementation progress. Prioritize original sources over news aggregators. Focus on identifying current bottlenecks, projected capacity increases from new fab construction, geopolitical factors affecting supply chains, and expert predictions for when supply will meet demand. Compile findings into a dense report covering current situation, ongoing solutions, and future outlook with specific timelines and quantitative data where available."

Generate {{ strategy.subagent_count }} comprehensive subagent tasks that will collectively provide excellent coverage of the user's query.

{{ ctx.output_format }}
  "#
}

function SynthesizeFindings(findings: AgentFinding[], strategy: ResearchStrategy, original_query: string, current_date: string) -> string {
  client CustomSonnet
  prompt #"
Synthesize research findings from all subagents into a comprehensive final report that excellently answers the user's original query.

Original Query: {{ original_query }}
Research Strategy: {{ strategy.approach }}
Query Type: {{ strategy.query_type }}
Current Date: {{ current_date }}

**Agent Findings to Synthesize:**
{% for finding in findings %}

**Agent: {{ finding.agent_name }}**
Task: {{ finding.task_name }}
Status: {{ finding.status }}
Sources Found: {{ finding.sources_found }}
Time Taken: {{ finding.time_taken_minutes }} minutes

**Key Findings Summary:**
{{ finding.summary }}

**Specific Facts Discovered:**
{% for fact in finding.key_facts %}
- {{ fact }}
{% endfor %}

**Tool Calls Executed ({{ finding.tool_calls | length }} total):**
{% for call in finding.tool_calls %}
- {{ call.tool_name }}: {{ call.description }}
{% if call.source_quality_score %}
  Source Quality: {{ call.source_quality_score }}/10
{% endif %}
{% endfor %}

{% if finding.source_quality_notes %}
**Source Quality Notes:** {{ finding.source_quality_notes }}
{% endif %}

**Methodology Used:** {{ finding.methodology_used }}

---
{% endfor %}

{{ SourceQualityGuidelines() }}
{{ ErrorHandlingGuidance() }}

**Report Synthesis Requirements:**

1. **Direct Query Response**: Lead with a clear, direct answer to the user's specific question
2. **Comprehensive Integration**: Weave together findings from all agents into a coherent narrative
3. **Evidence-Based**: Support all claims with specific facts, data, and evidence gathered by the subagents
4. **High Information Density**: Pack the report with valuable, specific information rather than general statements
5. **Clear Structure**: Use logical headings and organization for easy navigation
6. **Quality Assessment**: Evaluate and present the reliability of different sources and findings
7. **Completeness Check**: Ensure all aspects of the user's query have been addressed

**Critical Guidelines:**
- Do NOT include citations in the report (a separate citations agent will handle this)
- Do NOT include a references section or source list
- Focus on synthesizing and presenting the information, not documenting sources
- If subagents found conflicting information, present multiple perspectives with context
- If any aspects of the query couldn't be fully researched, acknowledge these limitations
- Maintain an appropriate level of confidence in conclusions based on source quality

**Output Format**: Comprehensive Markdown report that directly and thoroughly answers the user's query with excellent information density and clear organization.

{{ ctx.output_format }}
  "#
}

function EvaluateResearchCompleteness(query: string, findings: AgentFinding[], strategy: ResearchStrategy) -> ResearchQualityMetrics {
  client CustomSonnet
  prompt #"
Evaluate the completeness and quality of the research conducted for the user's query.

Original Query: {{ query }}
Research Strategy: {{ strategy.approach }}
Total Agents: {{ findings | length }}

**Research Results Summary:**
{% for finding in findings %}
- {{ finding.agent_name }}: {{ finding.status }}, {{ finding.sources_found }} sources, {{ finding.tool_calls | length }} tool calls
{% endfor %}

**Quality Assessment Framework:**

1. **Source Diversity**: How varied are the sources across different types, domains, and perspectives?
2. **Primary Source Ratio**: What percentage of sources are primary vs. secondary?
3. **Recency**: How current and up-to-date is the information gathered?
4. **Authority**: What is the overall authority level of sources consulted?
5. **Fact Density**: How rich is the factual information content?
6. **Coverage Completeness**: How thoroughly was the query addressed?

**Analysis Requirements:**
- Evaluate whether the research strategy was executed effectively
- Assess if the right tools were used appropriately
- Determine if the subagent allocation was optimal
- Identify any gaps in research coverage
- Rate the overall quality of sources used

**Quality Scoring (1.0-10.0 scale):**
- Source diversity: How well did agents access different types of sources?
- Primary source ratio: Percentage of primary vs secondary sources (higher is better)
- Recency score: How current/relevant is the information (higher is better)
- Authority score: Average credibility and expertise of sources (higher is better)
- Fact density: Information richness and specific data content (higher is better)
- Citation completeness: How well sources support claims (to be completed by citations agent)

Provide a comprehensive quality assessment of the research process and results.

{{ ctx.output_format }}
  "#
}
