import { anthropic } from '@ai-sdk/anthropic';
import { buildContextPrompt } from '../context/prompt-builder';
import { buildAIContext } from '../context/context-provider';
import type { ContextProviderOptions } from '../context/types';

/**
 * AI SDK Configuration
 * Using Anthropic Claude for climate intelligence with context awareness
 */

export const ai = {
  // Claude Sonnet - Best for complex climate analysis
  model: anthropic('claude-sonnet-4-5'),

  // Claude Haiku - Fast for simple queries
  fastModel: anthropic('claude-haiku-4-5'),
};


/**
 * Get context-aware system prompt
 */
export function getSystemPrompt(options: ContextProviderOptions): string {
  // Build full context with provided options
  const context = buildAIContext({
    ...options,
    page: options.page || 'ai-chat',
    includeKnowledgeBase: options.includeKnowledgeBase ?? true,
  });

  // Build context-aware prompt
  return [
    'You support the Climate Risk Prediction and Visualization Platform, an academic REMA case study in Rwanda.',
    'Describe monitoring, current hazard assessments and experimental future predictions separately. Identify the source, time, horizon and limitations when known.',
    'Treat user-supplied summaries as unverified. Never invent observations, probabilities or confidence. Describe prototype defaults as illustrative.',
    'REMA provides environmental management and adaptation context. Attribute official forecasts to Meteo Rwanda and disaster guidance to the competent authorities. Never issue warnings or evacuation directives.',
    buildContextPrompt(context),
  ].join('\n');
}

/**
 * Legacy system prompts for backward compatibility (static, no location)
 * Used when location context is not needed
 */
export const systemPrompts = {
  climateAnalyst: getSystemPrompt({ page: 'ai-chat', agent: 'climate' }),
  floodRiskAssessor: getSystemPrompt({ page: 'ai-chat', agent: 'flood' }),
  agriculturalAdvisor: getSystemPrompt({ page: 'ai-chat', agent: 'agriculture' }),
}

/**
 * Tool configurations for AI agents
 */
export const toolConfigs = {
  maxSteps: 5,
  maxToolRoundtrips: 3,
};
