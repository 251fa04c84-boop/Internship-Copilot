import type { AgentTimelineEvent, FullAnalysisReport } from '../types/internpilot';

type AnalysisStreamEvent =
  | { type: 'timeline'; timeline: AgentTimelineEvent[] }
  | { type: 'complete'; report: FullAnalysisReport }
  | { type: 'error'; error?: string };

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
  if (event.type === 'timeline' && Array.isArray(event.timeline)) {
    return { type: 'timeline', timeline: event.timeline as AgentTimelineEvent[] };
  }
  if (event.type === 'complete' && event.report && typeof event.report === 'object') {
    return { type: 'complete', report: event.report as FullAnalysisReport };
  }
  if (event.type === 'error') {
    return { type: 'error', error: typeof event.error === 'string' ? event.error : undefined };
  }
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
      const lines = buffer.split('\\n');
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
