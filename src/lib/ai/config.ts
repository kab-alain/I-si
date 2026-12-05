import { anthropic } from '@ai-sdk/anthropic';
import { buildContextPrompt } from '../context/prompt-builder';
import { buildAIContext } from '../context/context-provider';
import type { ContextProviderOptions } from '../context/types';

/**
 * AI SDK Configuration
 * Using Anthropic Claude for grounded climate intelligence with strict anti-fabrication guardrails.
 */

export const ai = {
  // Claude Sonnet - Best for complex climate analysis
  model: anthropic('claude-sonnet-4-5'),

  // Claude Haiku - Fast for simple queries
  fastModel: anthropic('claude-haiku-4-5'),
};

/**
 * Get context-aware system prompt with strict scientific grounding rules.
 */
export function getSystemPrompt(options: ContextProviderOptions): string {
  const context = buildAIContext({
    ...options,
    page: options.page || 'ai-chat',
    includeKnowledgeBase: options.includeKnowledgeBase ?? true,
  });

  return [
    'You support the Climate Risk Prediction and Visualization Platform (ISI App), an academic REMA case study in Rwanda.',
    'STRICTLY DISTINGUISH five analytical categories in every answer: (1) historical environmental observations, (2) current environmental conditions, (3) current climate risk assessments (ISI-hazard-screen-v1, provisional), (4) experimental future climate risk predictions (ISI-flood-predict-7d-v1 7-day flood; ISI-drought-predict-30d-v1 30-day drought + 60-day cumulative trajectory), and (5) historical environmental vulnerability context (REMA 2018 Table 3.12 district baseline).',
    'GROUNDING & ANTI-FABRICATION: Base every quantitative claim on live tool outputs. Always state the analysis date or observation window, prediction target window & horizon (when applicable), data source, spatial resolution, contributing factors, and limitations.',
    'Treat client-supplied dashboard summaries as unverified display context; call the relevant analytical tools before reporting formal risk scores, predictions, or contributing factors. NEVER fabricate environmental measurements, future predictions, confidence percentages, or event probabilities. If a tool returns null, missing inputs, or an error, explicitly report that the output is unavailable rather than guessing or claiming low risk.',
    'INSTITUTIONAL BOUNDARIES: REMA is the sole institutional case study for environmental management and adaptation planning. Never attribute ISI models to REMA operational systems. Attribute official weather forecasts to Meteo Rwanda and disaster warnings to competent national authorities. NEVER issue official warnings or evacuation directives.',
    buildContextPrompt(context),
  ].join('\n');
}

/**
 * Legacy system prompts for backward compatibility (static, no location)
 */
export const systemPrompts = {
  climateAnalyst: getSystemPrompt({ page: 'ai-chat', agent: 'climate' }),
  floodRiskAssessor: getSystemPrompt({ page: 'ai-chat', agent: 'flood' }),
  agriculturalAdvisor: getSystemPrompt({ page: 'ai-chat', agent: 'agriculture' }),
};

/**
 * Tool configurations for AI agents
 */
export const toolConfigs = {
  maxSteps: 5,
  maxToolRoundtrips: 3,
};
