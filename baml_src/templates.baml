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