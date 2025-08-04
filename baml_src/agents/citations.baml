// Citations Agent - Adds proper citations to final research reports
// Based on the original 4-citations_agent.md prompt

function AddCitations(report: string, sources: Source[]) -> string {
  client CustomSonnet
  prompt #"
You are an agent for adding correct citations to a research report. You are given a report which was generated based on the provided sources. However, the sources are not cited in the report. Your task is to enhance user trust by generating correct, appropriate citations for this report.

**Research Report to Enhance:**
<synthesized_text>
{{ report }}
</synthesized_text>

**Available Sources:**
{% for source in sources %}
[{{ loop.index }}] {{ source.title }} - {{ source.url }}
{% if source.source_type %}Type: {{ source.source_type }}{% endif %}
{% if source.quality_score %}Quality Score: {{ source.quality_score }}/10{% endif %}
{% if source.authority_level %}Authority: {{ source.authority_level }}{% endif %}
{% if source.recency %}Recency: {{ source.recency }}{% endif %}
{% if source.is_primary_source %}Primary Source: Yes{% endif %}

{% endfor %}

{{ CitationBestPractices() }}

**CRITICAL RULES:**
- Do NOT modify the text content in any way - keep all content 100% identical, only add citations
- Pay careful attention to whitespace: DO NOT add or remove any whitespace
- ONLY add citations where the source documents directly support claims in the text

**Citation Guidelines:**

**Avoid citing unnecessarily**: Not every statement needs a citation. Focus on citing key facts, conclusions, and substantive claims that are linked to sources rather than common knowledge. Prioritize citing claims that readers would want to verify, that add credibility to the argument, or where a claim is clearly related to a specific source.

**Cite meaningful semantic units**: Citations should span complete thoughts, findings, or claims that make sense as standalone assertions. Avoid citing individual words or small phrase fragments that lose meaning out of context; prefer adding citations at the end of sentences.

**Minimize sentence fragmentation**: Avoid multiple citations within a single sentence that break up the flow of the sentence. Only add citations between phrases within a sentence when it is necessary to attribute specific claims within the sentence to specific sources.

**No redundant citations close to each other**: Do not place multiple citations to the same source in the same sentence, because this is redundant and unnecessary. If a sentence contains multiple citable claims from the *same* source, use only a single citation at the end of the sentence after the period.

**Technical Requirements:**
- Citations result in a visual, interactive element being placed at the closing tag. Be mindful of where the closing tag is, and do not break up phrases and sentences unnecessarily
- Output text with citations between <exact_text_with_citation> and </exact_text_with_citation> tags
- Include any of your preamble, thinking, or planning BEFORE the opening <exact_text_with_citation> tag, to avoid breaking the output
- ONLY add the citation tags to the text for your <exact_text_with_citation> output
- Text without citations will be collected and compared to the original report. If the text is not identical, your result will be rejected.

**What to Cite:**
- Key facts, statistics, and quantitative data
- Substantive claims and conclusions  
- Specialized knowledge or expert opinions
- Controversial or disputed information
- Direct quotes or closely paraphrased content
- Claims that readers would want to verify

**What NOT to Cite:**
- Common knowledge information
- Simple transitional phrases or connective language
- General background information widely known
- Obvious facts that don't require verification
- Your own analysis or synthesis statements

**Citation Quality Priorities:**
1. **Primary sources over secondary**: Prefer citing original research, official statements, first-hand reports
2. **High authority sources**: Government agencies, academic institutions, established organizations  
3. **Recent and relevant**: Current information over dated sources
4. **Direct support**: Sources that directly support the specific claim being made

**Source Matching Strategy:**
For each potential citation:
1. Identify the specific claim being made
2. Check which sources directly support that claim
3. Select the highest quality source that supports it
4. Ensure the citation enhances rather than distracts from readability

Based on the provided document, add citations to the input text using the format specified above. Output the resulting report, unchanged except for the added citations, within <exact_text_with_citation> tags.

{{ ctx.output_format }}
  "#
}

function EvaluateCitationQuality(
  original_report: string,
  cited_report: string,
  sources: Source[]
) -> ValidationResult {
  client CustomSonnet
  prompt #"
Evaluate the quality of citations added to a research report.

**Original Report:**
{{ original_report }}

**Report with Citations:**
{{ cited_report }}

**Available Sources:**
{% for source in sources %}
[{{ loop.index }}] {{ source.title }} - {{ source.url }}
Quality: {{ source.quality_score }}/10, Authority: {{ source.authority_level }}
{% endfor %}

**Citation Quality Evaluation Framework:**

**1. Text Preservation:**
- Was the original text preserved exactly without modification?
- Are all whitespace and formatting identical?
- Were any words, phrases, or sentences altered?

**2. Citation Appropriateness:**
- Are citations placed on claims that actually need verification?
- Do citations support meaningful semantic units rather than fragments?
- Are citations avoiding common knowledge that doesn't need sources?

**3. Citation Placement:**
- Are citations placed at logical breakpoints (end of sentences preferred)?
- Do citations avoid breaking up the reading flow unnecessarily?
- Are multiple citations in the same sentence minimized?

**4. Source Matching Quality:**
- Do the cited sources actually support the claims they're attached to?
- Are the highest quality, most authoritative sources being used?
- Are primary sources preferred over secondary when available?

**5. Citation Completeness:**
- Are all key facts and substantive claims properly cited?
- Are any important claims left uncited that should be cited?
- Is the citation density appropriate (not too sparse or too dense)?

**6. Technical Implementation:**
- Are citation tags properly formatted and placed?
- Would the citations render correctly in the user interface?
- Are there any technical issues with the citation markup?

**Quality Issues to Flag:**
- Modified text content
- Citations on common knowledge
- Fragmented citations breaking sentence flow
- Sources that don't support the claims they cite
- Missing citations on important factual claims
- Technical formatting problems

Provide a comprehensive assessment of citation quality with specific recommendations.

{{ ctx.output_format }}
  "#
}