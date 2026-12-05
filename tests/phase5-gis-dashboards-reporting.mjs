import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = process.cwd();

registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolveCandidate = (basePath) => {
      const candidates = [
        basePath,
        `${basePath}.ts`,
        `${basePath}.tsx`,
        `${basePath}.json`,
        path.join(basePath, 'index.ts'),
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
      return null;
    };

    if (specifier.startsWith('@/')) {
      const hit = resolveCandidate(path.join(ROOT, 'src', specifier.slice(2)));
      if (hit) return hit;
    }

    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const hit = resolveCandidate(path.resolve(parentDir, specifier));
      if (hit) return hit;
    }

    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.endsWith('.json')) {
      const filePath = fileURLToPath(url);
      if (filePath.startsWith(path.join(ROOT, 'data')) || filePath.startsWith(path.join(ROOT, 'src'))) {
        const raw = fs.readFileSync(filePath, 'utf8');
        return {
          format: 'module',
          source: `export default ${raw};`,
          shortCircuit: true,
        };
      }
    }
    return nextLoad(url, context);
  },
});

const {
  RWANDA_DISTRICTS,
  RWANDA_PROVINCES,
  FIVE_PROVINCE_BENCHMARK_DISTRICTS,
  getDistrictByName,
  getDistrictsByProvince,
  findDistrictOption,
} = await import('@/lib/data/rwanda-districts');
const { districtContext } = await import('@/lib/server/district-context');
const {
  MAP_LAYERS,
  DEFAULT_ACTIVE_MAP_LAYERS,
  getMapLayerById,
} = await import('@/lib/data/map-layers');
const { buildCurrentVsFutureComparison } = await import('@/lib/data/risk-comparison');
const {
  buildReportCSV,
  buildReportHTML,
  buildReportJSON,
} = await import('@/lib/reports/export-report');
const { resolveLocation } = await import('@/lib/context/location-resolver');
const { getSystemPrompt } = await import('@/lib/ai/config');

test('rwanda-districts: all 30 ADM2 districts verify strictly inside geoBoundaries polygons with exact REMA 2018 values', () => {
  assert.equal(RWANDA_PROVINCES.length, 5);
  assert.equal(RWANDA_DISTRICTS.length, 30);
  assert.equal(FIVE_PROVINCE_BENCHMARK_DISTRICTS.length, 5);

  const provinceCounts = new Map();
  for (const district of RWANDA_DISTRICTS) {
    provinceCounts.set(district.province, (provinceCounts.get(district.province) ?? 0) + 1);

    const ctx = districtContext(district.lat, district.lon);
    assert.ok(ctx, `Representative point for ${district.name} must fall inside a Rwanda ADM2 polygon`);
    assert.equal(
      ctx.name,
      district.name,
      `Representative point for ${district.name} landed in ${ctx.name} instead`
    );
    assert.equal(ctx.exposure, district.rema2018.exposure, `REMA 2018 exposure mismatch for ${district.name}`);
    assert.equal(
      ctx.vulnerability,
      district.rema2018.vulnerability,
      `REMA 2018 vulnerability mismatch for ${district.name}`
    );
    assert.equal(ctx.year, 2018);
    assert.equal(ctx.contextType, 'historical_district_baseline');
  }

  assert.equal(provinceCounts.get('Kigali City'), 3);
  assert.equal(provinceCounts.get('Northern Province'), 5);
  assert.equal(provinceCounts.get('Southern Province'), 8);
  assert.equal(provinceCounts.get('Eastern Province'), 7);
  assert.equal(provinceCounts.get('Western Province'), 7);

  // Province filtering & aliases
  assert.equal(getDistrictByName('Gatsibo')?.province, 'Eastern Province');
  assert.equal(getDistrictsByProvince('All').length, 30);
  assert.equal(getDistrictsByProvince('Northern Province').length, 5);
  assert.equal(findDistrictOption('Kigali')?.name, 'Nyarugenge');
  assert.equal(findDistrictOption('Butare')?.name, 'Huye');
  assert.equal(findDistrictOption('Gisenyi')?.name, 'Rubavu');
  assert.equal(findDistrictOption('Ruhengeri')?.name, 'Musanze');
  assert.equal(findDistrictOption('Cyangugu')?.name, 'Rusizi');
  assert.equal(findDistrictOption('Kibuye')?.name, 'Karongi');
  assert.equal(findDistrictOption('Byumba')?.name, 'Gicumbi');
  assert.equal(findDistrictOption('Gitarama')?.name, 'Muhanga');
});

test('map-layers: excludes coastal LECZ layer, includes ADM2 & REMA 2018 layers, and enforces accurate metadata/legends', () => {
  assert.equal(getMapLayerById('nasa-flood-risk'), undefined, 'Coastal <10m LECZ layer must not be offered for highland Rwanda');
  assert.ok(DEFAULT_ACTIVE_MAP_LAYERS.includes('rwanda-adm2-boundaries'));

  const adm2 = getMapLayerById('rwanda-adm2-boundaries');
  const vuln = getMapLayerById('rema-2018-vulnerability');
  const exp = getMapLayerById('rema-2018-exposure');
  const airs = getMapLayerById('nasa-rainfall-anomaly');
  const waterMask = getMapLayerById('nasa-viirs-flood');

  assert.ok(adm2 && vuln && exp && airs && waterMask);
  assert.equal(vuln.category, 'vulnerability_context');
  assert.match(vuln.temporalCoverage, /2018/);
  assert.match(vuln.limitations, /distinct from current physical hazard/i);
  assert.equal(airs.units, 'mm/day');
  assert.match(airs.name, /AIRS Daily Precipitation/i);
  assert.match(waterMask.name, /Static Surface Water Mask/i);
  assert.match(waterMask.limitations, /does not detect temporary flood inundation/i);

  for (const layer of MAP_LAYERS) {
    assert.ok(layer.provider.length > 0, `${layer.id} missing provider`);
    assert.ok(layer.resolution.length > 0, `${layer.id} missing resolution`);
    assert.ok(layer.temporalCoverage.length > 0, `${layer.id} missing temporalCoverage`);
    assert.ok(layer.units.length > 0, `${layer.id} missing units`);
    assert.ok(layer.limitations.length > 0, `${layer.id} missing limitations`);
    assert.ok(layer.legendItems.length > 0, `${layer.id} missing legendItems`);
  }
});

test('risk-comparison: compares current assessment vs 7d flood & 30d drought predictions cleanly and respects nulls', () => {
  const baseAssessment = {
    lat: -1.9712,
    lon: 30.0322,
    generatedAt: '2026-12-05T10:00:00.000Z',
    from: '2026-11-04',
    asOf: '2026-12-03',
    dataLagDays: 2,
    maxLagDays: 10,
    isStale: false,
    flood: 0.30,
    drought: 0.55,
    peak: 18,
    rain7: 25,
    rain30: 70,
    normal30: 120,
    anomaly: 1.1,
    temperature: 21.4,
    rainDays: 30,
    weekRainDays: 7,
    temperatureDays: 30,
    missingInputs: [],
    method: 'ISI-hazard-screen-v1',
    source: 'NASA POWER daily',
    resolution: '0.5° × 0.625°',
    referenceMethod: '1991–2020 day-weighted monthly climatology',
    terrain: null,
    spectral: null,
    spectralStatus: 'unconfigured',
    spectralReason: 'Not configured',
    district: {
      name: 'Nyarugenge',
      exposure: 0.312,
      vulnerability: 0.475,
      year: 2018,
      contextType: 'historical_district_baseline',
      source: 'REMA (2018) Table 3.12',
      boundaryAttribution: 'geoBoundaries 2012 CC BY 4.0',
      note: 'Historical baseline',
    },
  };

  const prediction = {
    analysisType: 'prediction',
    lat: -1.9712,
    lon: 30.0322,
    generatedAt: '2026-12-05T10:05:00.000Z',
    district: baseAssessment.district,
    flood: {
      score: 0.62,
      classification: 'moderate',
      method: 'ISI-flood-predict-7d-v1',
      targetWindow: { from: '2026-12-06', to: '2026-12-12' },
    },
    drought: {
      score: 0.40,
      classification: 'moderate',
      cumulative60dScore: 0.48,
      cumulative60dClassification: 'moderate',
      method: 'ISI-drought-predict-30d-v1',
      targetWindow: { from: '2026-12-06', to: '2027-01-04' },
      cumulative60dWindow: { from: '2026-11-06', to: '2027-01-04' },
    },
  };

  const cmp = buildCurrentVsFutureComparison(baseAssessment, prediction);
  assert.equal(cmp.flood.futureHorizonDays, 7);
  assert.equal(cmp.flood.direction, 'increasing');
  assert.equal(cmp.flood.deltaPoints, 32.0);
  assert.equal(cmp.drought.futureHorizonDays, 30);
  assert.equal(cmp.drought.direction, 'decreasing');
  assert.equal(cmp.drought.deltaPoints, -15.0);
  assert.equal(cmp.drought.companionScore, 0.48);
  assert.equal(cmp.vulnerabilityContext.year, 2018);

  // Null / unavailable safety
  const nullCmp = buildCurrentVsFutureComparison({ ...baseAssessment, flood: null, drought: null }, null);
  assert.equal(nullCmp.flood.direction, 'unavailable');
  assert.equal(nullCmp.flood.delta, null);
  assert.equal(nullCmp.drought.direction, 'unavailable');
  assert.equal(nullCmp.drought.delta, null);
});

test('export-report: CSV, HTML, and JSON reports include region, hazard scope, periods, sources, factors, REMA 2018, limitations & sanitize injection', () => {
  const sampleReport = {
    location: '=Huye (<script>alert(1)</script>)',
    district: 'Huye',
    province: 'Southern Province',
    coordinates: { lat: -2.5321, lon: 29.7147 },
    hazardScope: 'combined',
    floodRisk: 0.42,
    droughtRisk: 0.58,
    assessmentMethod: 'ISI-hazard-screen-v1',
    timestamp: '2026-12-05T12:00:00.000Z',
    timeRange: '2026-11-04 to 2026-12-03',
    assessment: 'Provisional screen for Huye District.',
    dataSources: [
      {
        name: 'NASA POWER',
        role: 'Meteorological observations',
        resolution: '0.5° × 0.625°',
        period: '2026-11-04 to 2026-12-03',
      },
    ],
    contributingFactors: [
      {
        hazard: 'flood',
        name: '7-day NWP rainfall forecast',
        value: '84 mm',
        role: '7d flood calibrated predictor',
        source: 'Open-Meteo NWP',
      },
      {
        hazard: 'drought',
        name: 'Antecedent 30-day drought score',
        value: '58/100',
        role: '30d drought calibrated predictor',
        source: 'NASA POWER',
      },
    ],
    comparison: [
      {
        hazard: 'flood',
        currentScore: 0.42,
        futureScore: 0.55,
        deltaPoints: 13.0,
        direction: 'increasing',
        horizonDays: 7,
        interpretation: 'Experimental 7-day flood screen is +13.0 pts higher.',
      },
      {
        hazard: 'drought',
        currentScore: 0.58,
        futureScore: 0.44,
        deltaPoints: -14.0,
        direction: 'decreasing',
        horizonDays: 30,
        interpretation: 'Experimental 30-day drought screen is -14.0 pts lower.',
      },
    ],
    vulnerabilityContext: {
      district: 'Huye',
      province: 'Southern Province',
      exposure: 0.394,
      vulnerability: 0.566,
      year: 2018,
      source: 'REMA (2018) Table 3.12',
      boundaryAttribution: 'Open Data Rwanda / geoBoundaries 2012 CC BY 4.0',
      note: 'Historical 2018 district baseline only.',
    },
    limitations: ['Experimental research screening only; not official Meteo Rwanda forecasts.'],
    prediction: {
      generatedAt: '2026-12-05T12:00:00.000Z',
      flood7d: {
        score: 0.55,
        classification: 'moderate',
        targetWindow: '2026-12-06 to 2026-12-12 (7 days)',
        method: 'ISI-flood-predict-7d-v1',
        equation: 'y_flood = clip(0.11 + ...)',
        evaluationSummary: 'RMSE 0.1883, r=0.4562',
        summary: 'Moderate 7-day flood prediction.',
      },
      drought30d: {
        score: 0.44,
        cumulative60dScore: 0.51,
        cumulative60dWindow: '2026-11-06 to 2027-01-04',
        classification: 'moderate',
        targetWindow: '2026-12-06 to 2027-01-04 (30 days)',
        method: 'ISI-drought-predict-30d-v1',
        equation: 'y_drought = clip(0.24 + ...)',
        evaluationSummary: 'RMSE 0.2703, r=0.3925',
        summary: 'Moderate 30-day drought prediction.',
      },
    },
  };

  const csv = buildReportCSV(sampleReport);
  assert.ok(csv.includes("\"'=Huye"), 'CSV cell starting with = must be neutralized against spreadsheet formula injection');
  assert.ok(csv.includes('Southern Province'));
  assert.ok(csv.includes('ISI-flood-predict-7d-v1'));
  assert.ok(csv.includes('ISI-drought-predict-30d-v1'));
  assert.ok(csv.includes('historical_district_baseline'));
  assert.ok(csv.includes('0.566'));
  assert.ok(csv.includes('Limitations and institutional notice'));

  const html = buildReportHTML(sampleReport);
  assert.ok(!html.includes('<script>alert(1)</script>'), 'Raw script tags must be HTML-escaped');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('Section 1 — Current Environmental Hazard Assessment'));
  assert.ok(html.includes('Section 2 — Experimental Future Risk Predictions'));
  assert.ok(html.includes('Section 3 — Current Assessment vs Future Risk Change Comparison'));
  assert.ok(html.includes('Section 4 — Contributing Environmental Factors'));
  assert.ok(html.includes('Section 5 — Data Sources'));
  assert.ok(html.includes('Separate Historical Vulnerability Context — REMA (2018)'));
  assert.ok(html.includes('Methodology Limitations'));

  // Hazard scope filtering
  const floodOnlyJson = JSON.parse(buildReportJSON({ ...sampleReport, hazardScope: 'flood' }));
  assert.equal(floodOnlyJson.hazardScope, 'flood');
  assert.equal(floodOnlyJson.currentAssessment.floodScore, 0.42);
  assert.equal(floodOnlyJson.currentAssessment.droughtScore, null);
  assert.ok(floodOnlyJson.futurePredictions.flood7d);
  assert.equal(floodOnlyJson.futurePredictions.drought30d, null);
  assert.equal(floodOnlyJson.currentVsFutureComparison.length, 1);
  assert.equal(floodOnlyJson.currentVsFutureComparison[0].hazard, 'flood');
});

test('AI chat grounding: location-resolver resolves all 30 districts and system prompt enforces 5 categories & anti-fabrication rules', () => {
  for (const district of RWANDA_DISTRICTS) {
    const resolved = resolveLocation(district.name);
    assert.equal(resolved.found, true, `Failed to resolve ${district.name}`);
    assert.equal(resolved.type, 'district');
    assert.equal(resolved.confidence, 'high');
    assert.equal(resolved.province, district.province);
    assert.deepEqual(resolved.location, { lat: district.lat, lon: district.lon });
  }

  const prompt = getSystemPrompt({
    page: 'insights',
    agent: 'climate',
    location: { lat: -2.5321, lon: 29.7147 },
    locationName: 'Huye District (Southern Province)',
    data: {
      insights: {
        temperature: { average: 20.1, min: 17.2, max: 23.4, trend: 'stable' },
        precipitation: { total: 85.4, average: 2.8, max: 19.2, rainyDays: 12 },
      },
      visibleData: { timeRange: 30 },
    },
  });

  // Verify 5 analytical categories & strict grounding rules
  assert.match(prompt, /historical environmental observations/i);
  assert.match(prompt, /current environmental conditions/i);
  assert.match(prompt, /current climate risk assessments/i);
  assert.match(prompt, /experimental future climate risk predictions/i);
  assert.match(prompt, /REMA 2018 Table 3\.12/i);
  assert.match(prompt, /NEVER fabricate environmental measurements/i);
  assert.match(prompt, /NEVER issue official warnings or evacuation directives/i);
  assert.match(prompt, /Meteo Rwanda/i);
  assert.match(prompt, /unverified UI snapshot/i);
  assert.ok(!prompt.includes('Do NOT call tools for data that is already displayed above'));
});
