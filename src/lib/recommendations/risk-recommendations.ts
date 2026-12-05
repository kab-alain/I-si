/**
 * Decision Support — static recommendation mappings by risk type and level.
 * No AI; practical guidance for each calculated risk level.
 */

export type RiskCategory = 'flood' | 'drought' | 'overall';
export type RiskLevel = 'low' | 'medium' | 'high' | 'extreme';

const FLOOD_RECOMMENDATIONS: Record<RiskLevel, string[]> = {
  low: ['Continue monitoring rainfall and catchment conditions.'],
  medium: ['Compare recent rainfall accumulation with earlier periods.'],
  high: ['Review drainage, terrain and nearby exposed land with local environmental staff.'],
  extreme: ['Prioritize field verification and consult official information before taking action.'],
};

const DROUGHT_RECOMMENDATIONS: Record<RiskLevel, string[]> = {
  low: ['Track rainfall totals and vegetation condition through the season.'],
  medium: ['Review local soil moisture observations and water demand.'],
  high: ['Assess water availability and soil conservation options with local stakeholders.'],
  extreme: ['Prioritize validation of rainfall deficits and review adaptation priorities with district staff.'],
};

const OVERALL_RECOMMENDATIONS: Record<RiskLevel, string[]> = {
  low: ['Check the observation period and monitor changes.'],
  medium: ['Compare the contributing indicators with local observations.'],
  high: ['Review exposure and environmental sensitivity alongside the hazard indicators.'],
  extreme: ['Request a local environmental assessment and consult the competent authorities for official guidance.'],
};

export function normalizeRiskLevel(level: string): RiskLevel {
  const lower = level.toLowerCase();
  if (lower === 'extreme') return 'extreme';
  if (lower === 'high') return 'high';
  if (lower === 'medium' || lower === 'moderate') return 'medium';
  return 'low';
}

export function getRecommendations(
  category: RiskCategory,
  level: string
): string[] {
  const normalized = normalizeRiskLevel(level);
  switch (category) {
    case 'flood':
      return FLOOD_RECOMMENDATIONS[normalized];
    case 'drought':
      return DROUGHT_RECOMMENDATIONS[normalized];
    case 'overall':
      return OVERALL_RECOMMENDATIONS[normalized];
    default:
      return OVERALL_RECOMMENDATIONS[normalized];
  }
}

export function getCombinedRecommendations(
  floodLevel: string,
  droughtLevel: string
): { flood: string[]; drought: string[]; overall: string[] } {
  const floodNorm = normalizeRiskLevel(floodLevel);
  const droughtNorm = normalizeRiskLevel(droughtLevel);

  // Overall level is the higher of the two
  const levels: RiskLevel[] = ['low', 'medium', 'high', 'extreme'];
  const overallLevel =
    levels[Math.max(levels.indexOf(floodNorm), levels.indexOf(droughtNorm))];

  return {
    flood: FLOOD_RECOMMENDATIONS[floodNorm],
    drought: DROUGHT_RECOMMENDATIONS[droughtNorm],
    overall: OVERALL_RECOMMENDATIONS[overallLevel],
  };
}
