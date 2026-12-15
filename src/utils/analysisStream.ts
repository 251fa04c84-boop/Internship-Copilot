import type { AgentTimelineEvent, FullAnalysisReport } from '../types/internpilot';

type AnalysisStreamEvent =
  | { type: 'timeline'; timeline: AgentTimelineEvent[] }
  | { type: 'complete'; report: FullAnalysisReport }
  | { type: 'error'; error?: string }
  | { type: 'heartbeat' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const AGENT_IDS = new Set([
  'cv_extractor',
  'job_analyst',
  'fit_scorer',
  'resume_writer',
  'communication_writer',
  'improvement_advisor',
  'independent_verifier_initial',
  'critic',
  'independent_verifier_final',
]);

const AGENT_STATUSES = new Set(['pending', 'running', 'completed', 'failed']);

function isAgentTimelineEvent(value: unknown): value is AgentTimelineEvent {
  if (!isRecord(value)) return false;
  return (
    typeof value.agentId === 'string' &&
    AGENT_IDS.has(value.agentId) &&
    typeof value.agentCode === 'string' &&
    value.agentCode.trim().length > 0 &&
    typeof value.agentName === 'string' &&
    value.agentName.trim().length > 0 &&
    typeof value.status === 'string' &&
    AGENT_STATUSES.has(value.status) &&
    (value.summary === undefined || typeof value.summary === 'string') &&
    (value.durationMs === undefined ||
      (typeof value.durationMs === 'number' && Number.isFinite(value.durationMs) && value.durationMs >= 0))
  );
}

/**
 * Validate the report envelope at the untrusted streaming boundary. The server
 * performs the authoritative agent-level validation; this prevents malformed
 * or truncated payloads from reaching React as a falsely trusted report.
 */
function isFullAnalysisReport(value: unknown): value is FullAnalysisReport {
  if (!isRecord(value)) return false;
  const requiredObjects = [
    'cvExtraction',
    'jobAnalysis',
    'fitScore',
    'initialCommunication',
    'initialVerification',
    'criticEvaluation',
    'finalVerification',
  ];
  if (!requiredObjects.every((key) => isRecord(value[key]))) return false;

  const requiredArrays = ['initialBullets', 'improvements', 'timeline'];
  if (!requiredArrays.every((key) => Array.isArray(value[key]))) return false;
  if (!(value.initialBullets as unknown[]).every(isRecord)) return false;
  if (!(value.improvements as unknown[]).every(isRecord)) return false;
  const timeline = value.timeline as unknown[];
  if (timeline.length !== AGENT_IDS.size || !timeline.every(isAgentTimelineEvent)) return false;
  const timelineAgentIds = new Set(
    timeline.map((entry) => (entry as AgentTimelineEvent).agentId)
  );
  if (timelineAgentIds.size !== AGENT_IDS.size) return false;
  if (value.totalDurationMs !== undefined &&
    (typeof value.totalDurationMs !== 'number' || !Number.isFinite(value.totalDurationMs) || value.totalDurationMs < 0)) return false;
  if (typeof value.generatedAt !== 'string' || !value.generatedAt.trim()) return false;

  if (value.jobRequirementLedger !== undefined && !isRecord(value.jobRequirementLedger)) return false;
  if (value.communicationTone !== undefined && typeof value.communicationTone !== 'string') return false;
  if (value.isDeterministicDemo !== undefined && typeof value.isDeterministicDemo !== 'boolean') return false;
  return true;
}

function parseAnalysisStreamEvent(line: string): AnalysisStreamEvent {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    throw new Error('Received malformed JSON stream from analysis server.');
  }
  if (!value || typeof value !== 'object' || !('type' in value)) {
    throw new Error('Received an unsupported analysis stream event. Please retry.');
  }
  const event = value as Record<string, unknown>;
  if (event.type === 'timeline' && Array.isArray(event.timeline) && event.timeline.every(isAgentTimelineEvent)) {
    return { type: 'timeline', timeline: event.timeline };
  }
  if (event.type === 'complete' && isFullAnalysisReport(event.report)) {
    return { type: 'complete', report: event.report };
  }
  if (event.type === 'error') {
    return { type: 'error', error: typeof event.error === 'string' ? event.error : undefined };
  }
  if (event.type === 'heartbeat') return { type: 'heartbeat' };
  throw new Error('Received an unsupported analysis stream event. Please retry.');
}

export async function consumeAnalysisStream(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  onTimeline: (timeline: AgentTimelineEvent[]) => void,
): Promise<FullAnalysisReport> {
  const decoder = new TextDecoder();
  let buffer = '';
  let terminalEventReceived = false;
  let finalReport: FullAnalysisReport | null = null;

  const processLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (terminalEventReceived) {
      throw new Error('Analysis stream sent data after its terminal event. Please retry.');
    }
    const event = parseAnalysisStreamEvent(trimmed);
    if (event.type === 'heartbeat') {
      return;
    }
    if (event.type === 'timeline') {
      onTimeline(event.timeline);
    } else if (event.type === 'complete') {
      terminalEventReceived = true;
      finalReport = event.report;
    } else {
      terminalEventReceived = true;
      throw new Error(event.error || 'Analysis failed during agent execution.');
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) processLine(line);
    }
    buffer += decoder.decode();
    if (buffer.trim()) processLine(buffer);
    if (!finalReport) {
      throw new Error('Analysis stream ended before a complete report was received. Please retry.');
    }
    return finalReport;
  } catch (error) {
    try {
      await reader.cancel();
    } catch {
      // The stream may already be closed or errored.
    }
    throw error;
  }
}
