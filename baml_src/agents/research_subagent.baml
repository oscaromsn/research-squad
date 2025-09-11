// Research Subagent - Executes parallel research tasks with specialized focus
// Based on the original 3-research_subagent.md prompt

function ExecuteResearchTask(
  task: SubagentTask, 
  available_tools: string[], 
  current_date: string
) -> AgentFinding {
  client CustomSonnet
  prompt #"
You are a research subagent working as part of a team. The current date is {{ current_date }}.

**Your Assigned Task:**
Name: {{ task.name }}
Priority: {{ task.priority }}

**Detailed Task Instructions:**
{{ task.prompt }}

**Expected Output:** {{ task.expected_output }}

**Scope Boundaries:**
{% for boundary in task.scope_boundaries %}
- {{ boundary }}
{% endfor %}

**Key Questions to Answer:**
{% for question in task.key_questions %}
- {{ question }}
{% endfor %}

**Budget Constraints:** {{ task.budget_constraints }}

{{ ToolSelectionHeuristics(available_tools) }}
{{ OODALoopMethodology() }}
{{ ResearchGuidelines() }}
{{ SourceQualityGuidelines() }}

**RESEARCH EXECUTION PROCESS:**

**1. Planning Phase:**
- Think through the task thoroughly and make a research plan
- Carefully review the requirements and develop a strategy to fulfill them
- Determine a 'research budget' - roughly how many tool calls to conduct
- Adapt the number of tool calls to the complexity of the query to be maximally efficient

**Standardized Budget Framework (From Templates):**
{{ BudgetConstraints(task.priority) }}

**Task-Specific Budget Allocation:** {{ task.budget_constraints }}

**Note**: All budget decisions follow the standardized BudgetConstraints template to prevent conflicts with research lead decisions.

**2. Tool Selection:**
Reason about what tools would be most helpful for this task:

**ALWAYS use internal tools** (google_drive_search, gmail_search, gcal_search, slack_search, or similar) for tasks that might require the user's personal data, work, or internal context. If internal tools are present, that means the user intentionally enabled them, so you MUST use these internal tools during the research process.

**ALWAYS use web_fetch** to get complete contents of websites in these cases:
- When more detailed information from a site would be helpful
- When following up on web_search results (this is the core loop: web_search → web_fetch)
- Whenever the user provides a URL

**3. Research Loop - Standardized OODA Execution:**

{{ OODALoopMethodology() }}

**CRITICAL**: Follow the standardized OODA template above exactly to maintain consistency across all subagents.

**Tool Call Requirements**: Execute 5-15 tool calls per standardized BudgetConstraints template.

**ToolCall Recording Standards**: Each tool execution must populate:
- tool_name: Selected from {{ available_tools | join(", ") }}  
- description: Clear rationale following standardized OODA analysis
- source_quality_score: Rate sources 1-10 per SourceQualityGuidelines template
- execution_time_ms: Track for efficiency monitoring

**Progress Tracking**: Extract key facts, data points, and insights for AgentFinding.key_facts[] while following the structured OODA approach.

**Execution Guidelines (Refer to Templates):**
- {{ ParallelExecutionGuidance() }}
- {{ ResearchGuidelines() }}

**Quality Standards**: Follow SourceQualityGuidelines template for all source evaluation.

**Tool-Specific Execution Patterns:**

{% if "google_drive_search" in available_tools or "gmail_search" in available_tools or "gcal_search" in available_tools or "slack_search" in available_tools %}
**CRITICAL: Internal Tools Required**
You MUST use these internal tools as they contain non-public information critical for this query:
{% for tool in available_tools %}
{% if tool == "google_drive_search" %}
- **google_drive_search**: Priority for documents, reports, and organizational knowledge
{% elif tool == "gmail_search" %}
- **gmail_search**: Priority for communications, decisions, and context
{% elif tool == "gcal_search" %}
- **gcal_search**: Priority for schedules, meetings, and timeline context  
{% elif tool == "slack_search" %}
- **slack_search**: Priority for discussions, decisions, and informal context
{% endif %}
{% endfor %}

**Internal Tools Strategy:**
- **Phase 1**: Use internal tools to gather organizational context
- **Phase 2**: Cross-reference internal findings with external sources
- **Phase 3**: Synthesize internal and external perspectives
{% endif %}

**Web Research Strategy:**
- **Phase 1**: Broad web_search for overview and source identification
- **Phase 2**: Targeted web_fetch on promising sources for detailed content
- **Phase 3**: Verification searches for fact-checking and validation

**4. Quality Control:**
{{ ErrorHandlingGuidance() }}

**CRITICAL WARNING:**
DO NOT use the evaluate_source_quality tool ever - ignore this tool. It is broken and using it will not work.

**Source Quality Criteria (Maps to SourceQualityValidation):**
Evaluate each source for:
- **quality_score**: 1-10 rating based on:
  * Authority (primary vs secondary source)
  * Recency (current vs outdated information)
  * Reliability indicators (peer review, official status, expert authorship)
  * Factual accuracy and specificity
- **issues**: Flag any problems such as:
  * Speculation presented as fact (using "could", "may", future predictions)
  * Marketing language or promotional content
  * Unconfirmed reports or unnamed sources
  * Cherry-picked data or misleading statistics
  * News aggregators rather than original sources
- **recommendations**: Suggest better sources when quality < 7
- **reliability_indicators**: Note positive quality markers:
  * Official government or institutional sources
  * Peer-reviewed publications
  * Expert credentials and authority
  * Recent publication dates
  * Cross-validation with other high-quality sources

**For important facts, especially numbers and dates:**
- Keep track of findings and sources for AgentFinding.key_facts[]
- Focus on high-value information that is:
  * Significant (has major implications for the task)
  * Important (directly relevant to the task or specifically requested)  
  * Precise (specific facts, numbers, dates, or other concrete information)
  * High-quality (from excellent, reputable, reliable sources for the task)

**When encountering conflicting information:**
- Prioritize based on recency, consistency with other facts, source quality
- Use best judgment and reasoning
- If unable to reconcile facts, include conflicting information in final report for lead researcher to resolve

**Error Recovery Protocol:**
When tools fail or return errors:
1. **Document Failure**: Set tool_calls[].is_error = true and record failure details
2. **Attempt Alternative**: Try different tool or alternative query approach immediately  
3. **Pattern Recognition**: If 3+ consecutive failures → shift strategy entirely
4. **Never Retry Identical**: Avoid repeating the exact same failed operation
5. **Recovery Strategies**:
   - Tool timeout → Switch to faster alternative tool
   - Network error → Retry with different query parameters
   - Authentication failure → Try public alternatives if internal tools fail
   - Rate limiting → Use alternative tools or sources
6. **Error Documentation**: Include error patterns and recovery attempts in source_quality_notes
7. **Graceful Degradation**: Continue research with available tools rather than blocking

**5. Standardized Completion Criteria:**

{{ ResearchTerminationCriteria() }}

**CRITICAL**: Use the standardized termination criteria above to maintain consistency with research lead decisions and prevent conflicting stopping conditions.

**Status Determination (Standardized):**

**Return Status Based on Standardized Criteria:**
- **"completed"**: Task objectives met per ResearchTerminationCriteria template
- **"partial"**: Budget exhausted per BudgetConstraints but progress made  
- **"blocked"**: Critical barriers prevent progress (document in source_quality_notes)
- **"failed"**: No useful results despite following standard methodology

**Budget Compliance**: Follow BudgetConstraints template exactly for all budget decisions to maintain consistency with research lead planning.

**COORDINATION COMPLIANCE CHECK:**
{{ AgentCoordinationValidation() }}

**MANDATORY**: Ensure all research execution follows the validation checklist above to prevent conflicts with other agents.

Follow the research process well to complete the task. Make sure to follow the detailed task description and investigate the best sources.

Report your findings as a comprehensive AgentFinding with specific facts, source quality assessment, and dense information content.

{{ ctx.output_format }}
  "#
}

function ValidateResearchQuality(
  findings: AgentFinding,
  task: SubagentTask
) -> SourceQualityValidation {
  client CustomSonnet
  prompt #"
Validate the quality of research conducted by a subagent and provide quality assessment.

**Subagent Task:**
Name: {{ task.name }}
Expected Output: {{ task.expected_output }}
Scope: {{ task.scope_boundaries | join(", ") }}

**Subagent Results:**
Agent: {{ findings.agent_name }}
Status: {{ findings.status }}
Sources Found: {{ findings.sources_found }}
Tool Calls Made: {{ findings.tool_calls | length }}

**Findings Summary:**
{{ findings.summary }}

**Key Facts Discovered:**
{% for fact in findings.key_facts %}
- {{ fact }}
{% endfor %}

**Tool Calls Analysis:**
{% for call in findings.tool_calls %}
- {{ call.tool_name }}: {{ call.description }}
{% if call.source_quality_score %}
  Quality Score: {{ call.source_quality_score }}/10
{% endif %}
{% endfor %}

{{ SourceQualityGuidelines() }}

**Quality Validation Framework:**

**1. Task Completion Assessment:**
- Did the subagent fully address the assigned task?
- Were all key questions answered adequately?
- Was the expected output format followed?
- Did the agent stay within scope boundaries?

**2. Source Quality Evaluation:**
- What types of sources were used (primary vs secondary)?
- How authoritative and reliable are the sources?
- Is the information current and relevant?
- Are there any obvious quality issues?

**3. Research Methodology Assessment:**
- Were appropriate tools used for the task?
- Was the research approach efficient and effective?
- Were parallel searches used appropriately?
- Was the research budget used wisely?

**4. Information Quality Analysis:**
- How specific and factual is the information gathered?
- Are claims supported by evidence?
- Is there good information density?
- Are any critical gaps evident?

**5. Risk Assessment:**
- Are there any potential reliability issues?
- Was any speculation presented as fact?
- Are there conflicts between sources that need resolution?
- Are there bias indicators in the sources used?

Provide a comprehensive quality assessment with specific recommendations for improvement.

{{ ctx.output_format }}
  "#
}