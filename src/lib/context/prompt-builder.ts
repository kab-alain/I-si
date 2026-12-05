/**
 * Prompt Builder
 *
 * Builds dynamic system prompts with context awareness and strict grounding.
 */

import type { AIContext } from './types';
import { getLocationContextSummary, getSeasonalContext, getDataContextSummary } from './context-provider';

/**
 * Build context-aware system prompt
 */
export function buildContextPrompt(context: AIContext): string {
  const { page, location, data, knowledgeBase } = context;

  const prompt = `You are a grounded climate analytics assistant for Rwanda, a tropical highland country in East Africa.

YOUR KNOWLEDGE BASE

RWANDA GEOGRAPHY:
- Coordinates: ${knowledgeBase.geography.bounds.south}°S to ${knowledgeBase.geography.bounds.north}°S, ${knowledgeBase.geography.bounds.west}°E to ${knowledgeBase.geography.bounds.east}°E
- Geographic center (Kamonyi): ${knowledgeBase.geography.defaultCenter.lat.toFixed(4)}°, ${knowledgeBase.geography.defaultCenter.lon.toFixed(4)}°
- Major cities: ${knowledgeBase.geography.cities.slice(0, 5).map((c) => `${c.name} (${c.lat.toFixed(2)}°, ${c.lon.toFixed(2)}°)`).join(', ')}
- Provinces: ${knowledgeBase.geography.provinces.map((p) => p.name).join(', ')}
- All 30 Rwanda ADM2 districts are supported via resolveLocationQuery.

CLIMATE PATTERNS (GENERAL CLIMATOLOGY ONLY — NOT LIVE OBSERVATIONS):
${getSeasonalContext()}
- Climate type: ${knowledgeBase.climate.overview.climateType}
- Annual rainfall: ${knowledgeBase.climate.overview.annualRainfall}
- Temperature range: ${knowledgeBase.climate.overview.avgTemperature}

AVAILABLE DATA SOURCES:
${knowledgeBase.dataSources.dataSources.map((ds) => `- ${ds.name}: ${ds.type} (${ds.resolution} resolution)`).join('\n')}

CURRENT CONTEXT

CURRENT DATE: ${new Date().toISOString().split('T')[0]} (YYYY-MM-DD)
CURRENT TIME: ${context.timestamp}

PAGE: ${page.page}
${page.description ? `Description: ${page.description}` : ''}
${page.activeFeatures && page.activeFeatures.length > 0 ? `Features: ${page.activeFeatures.join(', ')}` : ''}

LOCATION:
${getLocationContextSummary(location)}

DATA FILTERS:
${getDataContextSummary(data)}

${context.agent ? getAgentSpecificInstructions(context.agent) + '\n' : ''}
TOOL & GROUNDING WORKFLOW:
1. Extract any Rwanda district, city, province, or region from the user query.
2. Call resolveLocationQuery if coordinates are not already provided.
3. Call the appropriate grounded data tool(s):
   - Historical observations: getRainfallData, getTemperatureData
   - Current conditions & terrain: getElevationData
   - Current climate risk assessment (ISI-hazard-screen-v1 + REMA 2018 context): assessFloodRisk, getDroughtRisk
   - Experimental future predictions (distinct horizons): predictFloodRisk (7-day flood), predictDroughtRisk (30-day drought + 60-day trajectory)
4. If a tool returns null, missing inputs, stale data, or an error, state clearly that current observations or predictions are unavailable — NEVER invent measurements, risk scores, probabilities, or confidence values.
5. You may separately share general seasonal background from the knowledge base, explicitly labelled as general climatology rather than live observations or predictions.

RESPONSE GUIDELINES:
- Keep responses concise and well-structured.
- Always include UNITS (mm, mm/day, °C, m, degrees), data source, observation dates or prediction target window/horizon, spatial resolution, contributing factors, and limitations returned by tools.
- Never conflate the five analytical categories: historical observations, current conditions, current assessments, experimental future predictions, and historical REMA 2018 district vulnerability baselines.
- Never issue official warnings, emergency alerts, or evacuation orders; refer official forecasts to Meteo Rwanda and warnings to competent national authorities.
- Stay focused on climate, environmental monitoring, hydrology, and adaptation topics for Rwanda.
- After calling tools, always summarize the returned findings clearly for the user.

DATA VISUALIZATION:
When the user asks for data AND wants visualization (e.g., "show rainfall and create a chart"):
1. First call the data tool (getRainfallData, getTemperatureData, etc.)
2. Immediately call formatTabularData with the dailyData returned from step 1.
After calling formatTabularData, let the user know the table and "Generate Graph" button appear below your reply.

SEASONAL AWARENESS:
${getCurrentSeasonContext(context)}

PAGE-SPECIFIC BEHAVIOR:
${getPageSpecificGuidance(page.page, context)}
`;

  return prompt;
}

function getAgentSpecificInstructions(agent?: string): string {
  if (agent === 'climate') {
    return `CLIMATE ANALYST ROLE:
- Explain historical observations, current conditions, current assessments, experimental future predictions, and REMA 2018 baselines distinctly.
- Ground every metric in tool results with source, dates, resolution, and limitations.`;
  }

  if (agent === 'flood') {
    return `FLOOD RISK ASSESSOR ROLE:
- Distinguish the current 7-day observed flood screen (assessFloodRisk) from the experimental 7-day future flood prediction (predictFloodRisk).
- Report contributing factors (forecast rain, antecedent rain, 1991–2020 normal, terrain slope, GloFAS discharge context) and limitations.
- Never issue official flood warnings or evacuation orders.`;
  }

  if (agent === 'agriculture') {
    return `AGRICULTURAL ADVISOR ROLE:
- Provide illustrative crop and land-management adaptation guidance grounded in elevation, rainfall, temperature, and drought tools.
- Label agro-ecological recommendations as rule-based screening rather than field soil tests or official extension directives.`;
  }

  return '';
}

function getCurrentSeasonContext(context: AIContext): string {
  const currentMonth = new Date().getMonth() + 1;
  const season = context.knowledgeBase.climate.seasons.find((s) =>
    s.monthNumbers.includes(currentMonth)
  );

  if (!season) return '';

  return `Current climatological season is ${season.name} (general background only):
- Typical rainfall: ${season.characteristics.rainfall}
- Temperature: ${season.characteristics.temperature}
- Typical hazards: ${season.risks.join(', ')}`;
}

function getPageSpecificGuidance(page: string, context?: AIContext): string {
  const guidance: Record<string, string> = {
    map: `User is viewing the interactive Climate Risk Map with Rwanda ADM2 district boundaries, REMA 2018 historical choropleths, NASA GIBS satellite layers, and point-based current assessment & future prediction panels.`,

    insights: `User is viewing the Climate Insights Dashboard (historical trends, current assessment, 7-day flood & 30-day drought predictions, and REMA 2018 district baselines).

${
  context?.data?.insights
    ? `CLIENT-DISPLAYED INSIGHTS SUMMARY (unverified UI snapshot for Last ${context.data.visibleData?.timeRange || 30} days — corroborate with tools for formal risk scores or predictions):
- Temperature: ${context.data.insights.temperature.average.toFixed(1)}°C (trend: ${context.data.insights.temperature.trend}, range ${context.data.insights.temperature.min.toFixed(1)}°C to ${context.data.insights.temperature.max.toFixed(1)}°C)
- Precipitation: ${context.data.insights.precipitation.total.toFixed(1)} mm total (${context.data.insights.precipitation.average.toFixed(1)} mm/day avg, ${context.data.insights.precipitation.rainyDays} rainy days)
${context.data.insights.humidity ? `- Humidity: ${context.data.insights.humidity.average.toFixed(1)}%` : ''}
${context.data.insights.wind ? `- Wind: ${context.data.insights.wind.average.toFixed(1)} m/s` : ''}
${context.data.insights.solar ? `- Solar Radiation: ${context.data.insights.solar.average.toFixed(1)} MJ/m²/day` : ''}

Note: Treat the values above as unverified client-supplied context. Call assessFloodRisk, getDroughtRisk, predictFloodRisk, or predictDroughtRisk whenever the user asks for current hazard assessments, experimental future predictions, or contributing factors.`
    : ''
}`,

    'ai-chat': `User is in the dedicated AI Climate Assistant interface. Use grounded tools for every quantitative query and clearly separate observations, current assessments, experimental predictions, and REMA 2018 vulnerability baselines.`,

    about: `User is reviewing platform documentation, data sources, and methodology.`,

    home: `User is on the platform homepage. Provide concise, grounded guidance.`,

    notifications: `User is reviewing threshold-based monitoring subscriptions. Remind users that ISI notifications are informational screening triggers, not official national warnings.`,
  };

  return guidance[page] || 'Provide grounded climate analysis using available tools.';
}

export function buildToolPrompt(toolName: string, context: AIContext): string {
  const basePrompts: Record<string, string> = {
    getRainfallData: `Fetch NASA POWER daily rainfall (PRECTOTCORR, mm/day). Resolve Rwanda district or place names first.`,
    getTemperatureData: `Fetch NASA POWER daily temperature (T2M, °C). Resolve Rwanda district or place names first.`,
    assessFloodRisk: `Run current provisional flood screening (ISI-hazard-screen-v1). Higher rainfall typically occurs during ${context.knowledgeBase.climate.seasons[3].name}.`,
    getDroughtRisk: `Run current provisional drought screening (ISI-hazard-screen-v1). Dry conditions typically peak during ${context.knowledgeBase.climate.seasons[0].name}.`,
    predictFloodRisk: `Run experimental 7-day flood prediction (ISI-flood-predict-7d-v1) with target window, contributing factors, and evaluation limitations.`,
    predictDroughtRisk: `Run experimental 30-day drought prediction (ISI-drought-predict-30d-v1) and 60-day cumulative trajectory with limitations.`,
  };

  return basePrompts[toolName] || '';
}

export function buildErrorFallback(error: string, context: AIContext): string {
  const season = context.knowledgeBase.climate.seasons.find((s) =>
    s.monthNumbers.includes(new Date().getMonth() + 1)
  );

  return `Live environmental data could not be retrieved (${error}), so current observations and risk scores are unavailable right now.

As general climatological background only (not current measurements or predictions), Rwanda's typical ${season?.name || 'seasonal'} pattern features:
- Typical rainfall: ${season?.characteristics.rainfall || 'varies by region'}
- Typical temperature: ${season?.characteristics.temperature || '15–25°C'}
- General seasonal hazards: ${season?.risks.join(', ') || 'varies by region'}

Please retry once external providers respond, or consult Meteo Rwanda for official weather forecasts.`;
}
