import type {
  AgentFinding,
  AgentStatus,
  ResearchSession,
  ResearchStrategy,
  Source,
} from "../../baml_client/types";

/**
 * SessionManager handles the lifecycle and state of research sessions
 * Provides session tracking, state management, and persistence capabilities
 */
export class SessionManager {
  private activeSessions: Map<string, ResearchSession> = new Map();
  private sessionHistory: ResearchSession[] = [];

  /**
   * Create a new research session
   */
  createSession(
    sessionId: string,
    query: string,
    _context: string
  ): ResearchSession {
    const session: ResearchSession = {
      session_id: sessionId,
      query,
      strategy: {
        query_type: "breadth_first", // Will be updated during planning
        approach: "pending",
        subagent_count: 0,
        methodology: "pending",
        estimated_time_minutes: 0,
        total_tool_calls: 0,
        expected_sources: 0,
      },
      agents: [],
      final_report: null,
      status: "planning",
      started_at: new Date().toISOString(),
      completed_at: null,
      total_sources: 0,
      total_tool_calls: 0,
      quality_score: null,
    };

    this.activeSessions.set(sessionId, session);
    return session;
  }

  /**
   * Update session with research strategy
   */
  updateSessionStrategy(sessionId: string, strategy: ResearchStrategy): void {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    session.strategy = strategy;
    session.status = "running";
    this.activeSessions.set(sessionId, session);
  }

  /**
   * Add agent finding to session
   */
  addAgentFinding(sessionId: string, finding: AgentFinding): void {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    session.agents.push(finding);

    // Update session statistics
    session.total_sources += finding.sources_found;
    session.total_tool_calls += finding.tool_calls.length;

    this.activeSessions.set(sessionId, session);
  }

  /**
   * Complete a research session
   */
  completeSession(
    session: ResearchSession,
    strategy: ResearchStrategy,
    findings: AgentFinding[],
    finalReport: string,
    sources: Source[]
  ): ResearchSession {
    const completedSession: ResearchSession = {
      ...session,
      strategy,
      agents: findings,
      final_report: finalReport,
      status: "completed",
      completed_at: new Date().toISOString(),
      total_sources: sources.length,
      total_tool_calls: findings.reduce(
        (sum, f) => sum + f.tool_calls.length,
        0
      ),
      quality_score: this.calculateQualityScore(findings, sources),
    };

    // Remove from active sessions and add to history
    this.activeSessions.delete(session.session_id);
    this.sessionHistory.push(completedSession);

    // Persist session if needed
    this.persistSession(completedSession);

    return completedSession;
  }

  /**
   * Mark a session as failed
   */
  failSession(sessionId: string, error: Error): ResearchSession {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    const failedSession: ResearchSession = {
      ...session,
      status: "failed",
      completed_at: new Date().toISOString(),
      final_report: `Research session failed: ${error.message}`,
    };

    this.activeSessions.delete(sessionId);
    this.sessionHistory.push(failedSession);

    return failedSession;
  }

  /**
   * Get current session status
   */
  getSession(sessionId: string): ResearchSession | undefined {
    return this.activeSessions.get(sessionId);
  }

  /**
   * Get all active sessions
   */
  getActiveSessions(): ResearchSession[] {
    return Array.from(this.activeSessions.values());
  }

  /**
   * Get session history
   */
  getSessionHistory(limit?: number): ResearchSession[] {
    if (limit) {
      return this.sessionHistory.slice(-limit);
    }
    return [...this.sessionHistory];
  }

  /**
   * Update agent status within a session
   */
  updateAgentStatus(
    sessionId: string,
    agentName: string,
    status: AgentStatus
  ): void {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    // Find and update existing agent or add new status
    const existingAgent = session.agents.find(
      (a) => a.agent_name === agentName
    );
    if (existingAgent) {
      // Update existing agent status - this would need to be extended
      // For now, we'll just log the status update
      console.log(`Agent ${agentName} status update:`, status);
    }

    this.activeSessions.set(sessionId, session);
  }

  /**
   * Get session statistics
   */
  getSessionStats(): {
    activeSessions: number;
    completedSessions: number;
    totalSessions: number;
    averageQuality: number;
    averageDuration: number;
  } {
    const completedSessions = this.sessionHistory.filter(
      (s) => s.status === "completed"
    );
    const totalQuality = completedSessions
      .filter((s) => s.quality_score !== null)
      .reduce((sum, s) => sum + (s.quality_score || 0), 0);

    const totalDuration = completedSessions
      .filter((s) => s.completed_at && s.started_at)
      .reduce((sum, s) => {
        const start = new Date(s.started_at).getTime();
        // The filter should prevent this, but we add a guard for safety
        if (!s.completed_at) {
          return sum;
        }
        const end = new Date(s.completed_at).getTime();
        return sum + (end - start);
      }, 0);

    return {
      activeSessions: this.activeSessions.size,
      completedSessions: completedSessions.length,
      totalSessions: this.activeSessions.size + this.sessionHistory.length,
      averageQuality:
        completedSessions.length > 0
          ? totalQuality / completedSessions.length
          : 0,
      averageDuration:
        completedSessions.length > 0
          ? totalDuration / completedSessions.length / 1000 / 60
          : 0, // minutes
    };
  }

  /**
   * Clean up old sessions to prevent memory leaks
   */
  cleanupOldSessions(maxAge: number = 24 * 60 * 60 * 1000): void {
    const cutoff = Date.now() - maxAge;

    // Clean up active sessions that are too old
    for (const [sessionId, session] of this.activeSessions.entries()) {
      const sessionTime = new Date(session.started_at).getTime();
      if (sessionTime < cutoff) {
        console.warn(`Cleaning up stale active session: ${sessionId}`);
        this.activeSessions.delete(sessionId);
      }
    }

    // Clean up old history entries (keep last 100)
    if (this.sessionHistory.length > 100) {
      this.sessionHistory = this.sessionHistory.slice(-100);
    }
  }

  /**
   * Calculate quality score for a completed session
   */
  private calculateQualityScore(
    findings: AgentFinding[],
    sources: Source[]
  ): number {
    if (findings.length === 0) return 0;

    let totalScore = 0;
    let factors = 0;

    // Factor 1: Agent completion rate
    const successfulAgents = findings.filter(
      (f) => f.status === "completed"
    ).length;
    const completionRate = successfulAgents / findings.length;
    totalScore += completionRate * 10;
    factors++;

    // Factor 2: Source quality average
    if (sources.length > 0) {
      const avgSourceQuality =
        sources.reduce((sum, s) => sum + s.quality_score, 0) / sources.length;
      totalScore += avgSourceQuality;
      factors++;
    }

    // Factor 3: Information density (key facts per agent)
    const totalKeyFacts = findings.reduce(
      (sum, f) => sum + f.key_facts.length,
      0
    );
    const factsPerAgent = totalKeyFacts / findings.length;
    const factsDensityScore = Math.min((factsPerAgent / 5) * 10, 10); // Scale to 10, cap at 5 facts per agent
    totalScore += factsDensityScore;
    factors++;

    return factors > 0 ? totalScore / factors : 0;
  }

  /**
   * Persist session to storage (implement based on your storage needs)
   */
  private persistSession(session: ResearchSession): void {
    // Implementation depends on your storage requirements
    // Could save to file system, database, etc.
    console.log(`📝 Session completed: ${session.session_id}`);
    console.log(`📊 Quality Score: ${session.quality_score?.toFixed(1)}/10`);
    console.log(`⏱️  Duration: ${this.getSessionDuration(session)} minutes`);
    console.log(
      `🔍 Agents: ${session.agents.length}, Sources: ${session.total_sources}, Tools: ${session.total_tool_calls}`
    );
  }

  /**
   * Get session duration in minutes
   */
  private getSessionDuration(session: ResearchSession): number {
    if (!session.completed_at) return 0;

    const start = new Date(session.started_at).getTime();
    const end = new Date(session.completed_at).getTime();
    return Math.round(((end - start) / 1000 / 60) * 10) / 10; // Round to 1 decimal
  }

  /**
   * Export session data for analysis or backup
   */
  exportSession(sessionId: string): string {
    const session =
      this.activeSessions.get(sessionId) ||
      this.sessionHistory.find((s) => s.session_id === sessionId);

    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    return JSON.stringify(session, null, 2);
  }

  /**
   * Import session data from backup
   */
  importSession(sessionData: string): void {
    try {
      const session: ResearchSession = JSON.parse(sessionData);

      // Validate basic session structure
      if (!session.session_id || !session.query || !session.status) {
        throw new Error("Invalid session data format");
      }

      // Add to history if completed, or to active sessions if still running
      if (session.status === "completed" || session.status === "failed") {
        this.sessionHistory.push(session);
      } else {
        this.activeSessions.set(session.session_id, session);
      }
    } catch (error) {
      throw new Error(`Failed to import session: ${error}`);
    }
  }
}
