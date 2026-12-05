import { readJson } from '@/lib/server/provider-request';
import { authorize, takeBudget } from '@/lib/auth/session';
import { streamText, convertToModelMessages, stepCountIs } from 'ai';
import { ai, getSystemPrompt } from '@/lib/ai/config';
import { climateTools } from '@/lib/ai/tools';
import type { AgentType } from '@/lib/context/types';
import { toolConfigs } from '@/lib/ai/config';

export const runtime = 'nodejs';
export const maxDuration = 30;

/**
 * Helper to calculate start date from timeRange in days
 */
function calculateStartDate(daysAgo: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date.toISOString().split('T')[0];
}

export async function POST(req: Request) {
  try {
    const access = await authorize(req);
    if (access.error) return access.error;
    const input = await readJson(req, 96000);
    if (!input || typeof input !== 'object' || !('messages' in input)) {
      return Response.json({ error: 'Invalid conversation' }, { status: 400 });
    }
    const { messages, agent = 'climateAnalyst', location, locationName, insights } = input as Record<string, any>;

    if (!Array.isArray(messages) || messages.length > 50 || JSON.stringify(messages).length > 64000 ||
        (insights && JSON.stringify(insights).length > 16000)) {
      return Response.json({ error: 'Conversation too large or invalid' }, { status: 400 });
    }
    if (!(await takeBudget('chat', access.user.id, 20, 600))) {
      return Response.json({ error: 'Chat request limit reached' }, { status: 429 });
    }

    // Map frontend agent names to internal agent types
    const agentMap: Record<string, AgentType> = {
      climateAnalyst: 'climate',
      floodRiskAssessor: 'flood',
      agriculturalAdvisor: 'agriculture',
    };

    const agentType = agentMap[agent] || 'climate';
    const resolvedLocation = location || (insights?.location ? { lat: insights.location.lat, lon: insights.location.lon } : undefined);
    const resolvedLocationName = typeof locationName === 'string'
      ? locationName
      : typeof insights?.location?.name === 'string'
        ? insights.location.name
        : undefined;

    // Build context with insights data if available
    const prompt = getSystemPrompt({
      page: insights ? 'insights' : 'ai-chat',
      agent: agentType,
      location: resolvedLocation,
      locationName: resolvedLocationName,
      data: insights ? {
        insights: insights.summary,
        dateRange: {
          start: calculateStartDate(insights.timeRange),
          end: new Date().toISOString().split('T')[0]
        },
        visibleData: {
          activeView: insights.activeTab,
          viewMode: insights.viewMode,
          timeRange: insights.timeRange,
        }
      } : undefined
    })
    
    // Convert UI messages to model messages
    const modelMessages = convertToModelMessages(messages);

    const result = streamText({
      model: ai.fastModel,
      system: prompt,
      messages: modelMessages,
      tools: climateTools,
      stopWhen: stepCountIs(toolConfigs.maxSteps)
    });

    // Return as UI message stream response
    return result.toUIMessageStreamResponse();
  } catch {
    console.error('Chat service failed');
    return new Response(
      JSON.stringify({ error: 'Failed to process chat request' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
