'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigation } from '@/components/navigation';
import { useInsightsStore, buildInsightsSummary } from '@/lib/store/insights-store';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Download, RefreshCw, Calendar, History, TrendingUp, MapPin } from 'lucide-react';
import {
  useHistoricalTemperature,
  useHistoricalPrecipitation,
  useClimateStatistics,
  useMultiLocationComparison,
  useHumidityData,
  useWindData,
  useSolarRadiationData,
} from '@/hooks/use-historical-climate-data';
import { useLocationAnalytics } from '@/hooks/use-location-analytics';
import { useLocationPredictions } from '@/hooks/use-location-predictions';
import { DownloadReportIconButton } from '@/components/download-report-button';
import { CurrentAssessmentCard, assessmentReport } from '@/components/current-assessment-card';
import { FuturePredictionsCard } from '@/components/future-predictions-card';
import { RiskComparisonCard } from '@/components/risk-comparison-card';
import { TemperatureChart } from '@/components/charts/temperature-chart';
import { PrecipitationChart } from '@/components/charts/precipitation-chart';
import { ComparisonChart } from '@/components/charts/comparison-chart';
import { StatisticsCards } from '@/components/charts/statistics-cards';
import { HumidityChart } from '@/components/charts/humidity-chart';
import { WindChart } from '@/components/charts/wind-chart';
import { SolarRadiationChart } from '@/components/charts/solar-radiation-chart';
import { SatelliteAnalytics } from './components/satellite-analytics';
import { ClimateIndicesDashboard } from './components/climate-indices-dashboard';
import { ExtremeWeatherEvents } from './components/extreme-weather-events';
import { HistoricalMode } from './components/historical-mode';
import { InsightsAIHelper } from '@/components/insights-ai-helper';
import { AlertsManagementPanel } from '@/components/alerts-management-panel';
import { ScenarioAnalysisPanel } from '@/components/scenario-analysis-panel';
import { ModelPerformancePanel } from '@/components/model-performance-panel';
import { NationalRiskSummaryPanel } from '@/components/national-risk-summary-panel';
import {
  DEFAULT_DISTRICT_NAME,
  RWANDA_PROVINCES,
  getDistrictByName,
  getDistrictsByProvince,
  type RwandaProvince,
} from '@/lib/data/rwanda-districts';
import toast from 'react-hot-toast';
import { AuthGuard } from '@/components/auth-guard';

type ChartType = 'line' | 'bar' | 'area';

export default function InsightsPage() {
  return (
    <div className="min-h-screen bg-background">
      <Navigation />

      <AuthGuard allowedRoles={['analyst', 'admin']}>
        <DashboardContent />
      </AuthGuard>
    </div>
  );
}

function DashboardContent() {
  const viewMode = useInsightsStore((state) => state.viewMode);
  const setViewMode = useInsightsStore((state) => state.setViewMode);
  const timeRange = useInsightsStore((state) => state.timeRange);
  const setTimeRange = useInsightsStore((state) => state.setTimeRange);
  const chartType = useInsightsStore((state) => state.chartType);
  const setChartType = useInsightsStore((state) => state.setChartType);
  const activeTab = useInsightsStore((state) => state.activeTab);
  const setActiveTab = useInsightsStore((state) => state.setActiveTab);
  const setSummary = useInsightsStore((state) => state.setSummary);
  const setStoreLocation = useInsightsStore((state) => state.setLocation);

  // Geographical filter state (30 Rwanda ADM2 districts across 5 provinces)
  const [selectedProvince, setSelectedProvince] = useState<RwandaProvince | 'All'>('All');
  const [selectedDistrictName, setSelectedDistrictName] = useState<string>(DEFAULT_DISTRICT_NAME);

  const selectedDistrict = useMemo(
    () => getDistrictByName(selectedDistrictName) ?? getDistrictByName(DEFAULT_DISTRICT_NAME)!,
    [selectedDistrictName]
  );

  const availableDistricts = useMemo(
    () => getDistrictsByProvince(selectedProvince),
    [selectedProvince]
  );

  const handleProvinceChange = (province: RwandaProvince | 'All') => {
    setSelectedProvince(province);
    const list = getDistrictsByProvince(province);
    if (list.length > 0 && !list.some((d) => d.name === selectedDistrictName)) {
      setSelectedDistrictName(list[0].name);
    }
  };

  // Sync selected district to Insights Zustand store for AI Chat context
  useEffect(() => {
    setStoreLocation({
      name: `${selectedDistrict.name} District (${selectedDistrict.province})`,
      lat: selectedDistrict.lat,
      lon: selectedDistrict.lon,
    });
  }, [selectedDistrict, setStoreLocation]);

  const { data: tempData, isLoading: tempLoading, refetch: refetchTemp } =
    useHistoricalTemperature(timeRange, selectedDistrict.lat, selectedDistrict.lon);
  const { data: precipData, isLoading: precipLoading, refetch: refetchPrecip } =
    useHistoricalPrecipitation(timeRange, selectedDistrict.lat, selectedDistrict.lon);
  const { data: stats, isLoading: statsLoading } =
    useClimateStatistics(timeRange, selectedDistrict.lat, selectedDistrict.lon);
  const { data: comparisonData, isLoading: comparisonLoading } = useMultiLocationComparison();
  const { data: humidityData } =
    useHumidityData(timeRange, selectedDistrict.lat, selectedDistrict.lon);
  const { data: windData } =
    useWindData(timeRange, selectedDistrict.lat, selectedDistrict.lon);
  const { data: solarData } =
    useSolarRadiationData(timeRange, selectedDistrict.lat, selectedDistrict.lon);

  const { data: locationRisk } = useLocationAnalytics(
    selectedDistrict.lat,
    selectedDistrict.lon,
    viewMode === 'current'
  );
  const { data: locationPred } = useLocationPredictions(
    selectedDistrict.lat,
    selectedDistrict.lon,
    viewMode === 'current'
  );

  const prevSummaryRef = useRef<string | null>(null);

  useEffect(() => {
    if (stats) {
      const newSummary = buildInsightsSummary(stats);
      const newSummaryStr = JSON.stringify(newSummary);
      if (prevSummaryRef.current !== newSummaryStr) {
        prevSummaryRef.current = newSummaryStr;
        setSummary(newSummary);
      }
    }
  }, [stats, setSummary]);

  const handleRefresh = () => {
    refetchTemp();
    refetchPrecip();
    toast.success(`Refreshed observations for ${selectedDistrict.name} District`);
  };

  const handleExportRawJson = () => {
    const exportData = {
      region: {
        district: selectedDistrict.name,
        province: selectedDistrict.province,
        lat: selectedDistrict.lat,
        lon: selectedDistrict.lon,
      },
      historicalObservationWindowDays: timeRange,
      generatedAt: new Date().toISOString(),
      source: 'NASA POWER daily (0.5° × 0.625° grid)',
      statistics: stats,
      temperatureData: tempData,
      precipitationData: precipData,
      currentAssessment: locationRisk ?? null,
      futurePredictions: locationPred ?? null,
      rema2018Baseline: {
        ...selectedDistrict.rema2018,
        year: 2018,
        source: 'REMA (2018) Table 3.12',
      },
      locationComparison: comparisonData,
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `climate-insights-${selectedDistrict.name.toLowerCase()}-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Time-series & analytics JSON exported');
  };

  const isLoading = tempLoading || precipLoading || statsLoading;
  const districtLabel = `${selectedDistrict.name} District, ${selectedDistrict.province}`;

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold mb-1">Climate Insights Dashboard</h1>
            <p className="text-sm text-muted-foreground">
              {viewMode === 'current'
                ? 'Environmental observations, current hazard assessments, experimental future predictions, and dated REMA 2018 vulnerability context'
                : 'Multi-year historical flood and drought observation archive (3–10 years)'}
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 p-1 bg-muted rounded-lg">
              <Button
                variant={viewMode === 'current' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('current')}
                className="gap-2"
              >
                <TrendingUp className="h-4 w-4" />
                Current &amp; Predictive
              </Button>
              <Button
                variant={viewMode === 'historical' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('historical')}
                className="gap-2"
              >
                <History className="h-4 w-4" />
                Historical Mode
              </Button>
            </div>
          </div>
        </div>

        {/* Geographical Filter Bar + Controls */}
        <div className="rounded-xl border bg-card p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <MapPin className="h-4 w-4 text-primary" />
              <span>Region Filter:</span>
            </div>

            <Select
              value={selectedProvince}
              onValueChange={(v) => handleProvinceChange(v as RwandaProvince | 'All')}
            >
              <SelectTrigger className="w-[175px] h-8 text-xs">
                <SelectValue placeholder="All Provinces" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Provinces (30)</SelectItem>
                {RWANDA_PROVINCES.map((prov) => (
                  <SelectItem key={prov} value={prov}>
                    {prov}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedDistrict.name} onValueChange={setSelectedDistrictName}>
              <SelectTrigger className="w-[180px] h-8 text-xs">
                <SelectValue placeholder="Select district" />
              </SelectTrigger>
              <SelectContent>
                {availableDistricts.map((d) => (
                  <SelectItem key={d.name} value={d.name}>
                    {d.name} District
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <span className="text-[11px] font-mono text-muted-foreground">
              {selectedDistrict.lat.toFixed(4)}°, {selectedDistrict.lon.toFixed(4)}°E
            </span>
          </div>

          {viewMode === 'current' && (
            <div className="flex items-center gap-2 flex-wrap">
              <Select value={timeRange.toString()} onValueChange={(v) => setTimeRange(Number(v))}>
                <SelectTrigger className="w-[145px] h-8 text-xs">
                  <Calendar className="h-3.5 w-3.5 mr-1.5" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">Last 7 days</SelectItem>
                  <SelectItem value="14">Last 14 days</SelectItem>
                  <SelectItem value="30">Last 30 days</SelectItem>
                  <SelectItem value="60">Last 60 days</SelectItem>
                  <SelectItem value="90">Last 90 days</SelectItem>
                </SelectContent>
              </Select>

              <Select value={chartType} onValueChange={(v: ChartType) => setChartType(v)}>
                <SelectTrigger className="w-[125px] h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="line">Line Chart</SelectItem>
                  <SelectItem value="bar">Bar Chart</SelectItem>
                  <SelectItem value="area">Area Chart</SelectItem>
                </SelectContent>
              </Select>

              <Button
                onClick={handleRefresh}
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={isLoading}
                title="Refresh NASA POWER observations"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </Button>

              <Button onClick={handleExportRawJson} variant="outline" size="sm" className="h-8 text-xs">
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Time-Series JSON
              </Button>

              {locationRisk && (
                <DownloadReportIconButton reportData={assessmentReport(locationRisk, locationPred)} />
              )}
            </div>
          )}
        </div>

        {/* 5-Category Analytical Distinction Key */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground">Data Categories:</span>
          <Badge variant="outline" className="text-[10px]">
            1. Historical Observations (NASA POWER / Archive)
          </Badge>
          <Badge variant="outline" className="text-[10px]">
            2. Current Conditions (Sentinel-2 / DEM / T2M)
          </Badge>
          <Badge variant="outline" className="text-[10px]">
            3. Current Assessment (ISI-hazard-screen-v1)
          </Badge>
          <Badge variant="secondary" className="text-[10px]">
            4. Experimental Future Predictions (7d Flood / 30d Drought)
          </Badge>
          <Badge variant="outline" className="text-[10px] border-amber-500/40 text-amber-700 dark:text-amber-300">
            5. Vulnerability Baseline (REMA 2018 Table 3.12)
          </Badge>
        </div>
      </div>

      {/* Conditional Content Based on View Mode */}
      {viewMode === 'historical' && (
        <HistoricalMode
          lat={selectedDistrict.lat}
          lon={selectedDistrict.lon}
          locationName={`${selectedDistrict.name} District (${selectedDistrict.province}), Rwanda`}
        />
      )}

      {viewMode === 'current' && (
        <>
          {/* Section A: Separate Current Assessment & Experimental Future Predictions */}
          <div className="grid lg:grid-cols-2 gap-6 mb-6">
            <CurrentAssessmentCard lat={selectedDistrict.lat} lon={selectedDistrict.lon} />
            <FuturePredictionsCard lat={selectedDistrict.lat} lon={selectedDistrict.lon} />
          </div>

          {/* Section B: Side-by-Side Current Assessment vs Future Risk Change Comparison */}
          <div className="mb-6">
            <RiskComparisonCard lat={selectedDistrict.lat} lon={selectedDistrict.lon} />
          </div>

          {/* Section C: Historical Environmental Observation Summary */}
          {stats && !statsLoading && (
            <div className="mb-6 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="text-sm font-semibold text-foreground">
                  Recent Observed Meteorological Summary — {districtLabel}
                </h2>
                <span className="text-xs text-muted-foreground font-mono">
                  Historical Environmental Observations · NASA POWER 0.5° × 0.625° · Last {timeRange} days
                </span>
              </div>
              <StatisticsCards stats={stats} period={timeRange} />
            </div>
          )}

          {/* Main Content: AI Helper + Analytical Tabs */}
          <div className="grid lg:grid-cols-3 gap-6 mb-6">
            <div className="lg:col-span-1">
              <div className="lg:sticky lg:top-4">
                <InsightsAIHelper
                  stats={stats}
                  currentTimeRange={timeRange}
                  locationName={districtLabel}
                />
              </div>
            </div>

            <div className="lg:col-span-2">
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="flex flex-wrap h-auto gap-1 w-full justify-start p-1">
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="detailed">Detailed</TabsTrigger>
                  <TabsTrigger value="comparison">Compare</TabsTrigger>
                  <TabsTrigger value="scenarios">Scenarios</TabsTrigger>
                  <TabsTrigger value="models">ML Models</TabsTrigger>
                  <TabsTrigger value="national">National (30)</TabsTrigger>
                  <TabsTrigger value="satellite">Satellite</TabsTrigger>
                  <TabsTrigger value="indices">Indices</TabsTrigger>
                  <TabsTrigger value="extreme">Extreme</TabsTrigger>
                  <TabsTrigger value="reviews">Reviews</TabsTrigger>
                </TabsList>

                <TabsContent value="overview" className="mt-6 space-y-6">
                  {isLoading ? (
                    <div className="grid md:grid-cols-2 gap-6">
                      {[1, 2, 3, 4].map((i) => (
                        <Card key={i}>
                          <CardContent className="pt-6">
                            <div className="animate-pulse space-y-3">
                              <div className="h-4 bg-muted rounded w-1/2"></div>
                              <div className="h-64 bg-muted rounded"></div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  ) : (
                    <div className="grid md:grid-cols-2 gap-6">
                      {tempData && (
                        <TemperatureChart
                          data={tempData}
                          trend={stats?.temperature.trend}
                          chartType={chartType}
                        />
                      )}
                      {precipData && <PrecipitationChart data={precipData} chartType={chartType} />}
                      {humidityData && <HumidityChart data={humidityData} chartType={chartType} />}
                      {windData && <WindChart data={windData} chartType={chartType} />}
                    </div>
                  )}

                  <div className="grid md:grid-cols-2 gap-6">
                    {solarData && <SolarRadiationChart data={solarData} chartType={chartType} />}
                    <Card>
                      <CardHeader>
                        <CardTitle>Observed Period Extremes ({selectedDistrict.name})</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="p-3 bg-muted rounded-lg">
                            <p className="text-xs font-medium mb-1">Warmest Day</p>
                            <p className="text-xl font-bold">
                              {stats ? `${stats.temperature.max.toFixed(1)}°C` : 'N/A'}
                            </p>
                          </div>
                          <div className="p-3 bg-muted rounded-lg">
                            <p className="text-xs font-medium mb-1">Coolest Day</p>
                            <p className="text-xl font-bold">
                              {stats ? `${stats.temperature.min.toFixed(1)}°C` : 'N/A'}
                            </p>
                          </div>
                          <div className="p-3 bg-muted rounded-lg">
                            <p className="text-xs font-medium mb-1">Wettest Day</p>
                            <p className="text-xl font-bold">
                              {stats ? `${stats.precipitation.max.toFixed(1)} mm` : 'N/A'}
                            </p>
                          </div>
                          <div className="p-3 bg-muted rounded-lg">
                            <p className="text-xs font-medium mb-1">Total Rain</p>
                            <p className="text-xl font-bold">
                              {stats ? `${stats.precipitation.total.toFixed(0)} mm` : 'N/A'}
                            </p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </TabsContent>

                <TabsContent value="detailed" className="mt-6 space-y-6">
                  <div className="grid lg:grid-cols-2 gap-6">
                    <Card>
                      <CardHeader>
                        <CardTitle>Temperature Analysis ({selectedDistrict.name})</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2">
                          <div className="flex justify-between">
                            <span className="text-sm">Average</span>
                            <span className="font-semibold">
                              {stats ? `${stats.temperature.average.toFixed(1)}°C` : 'Unavailable'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-sm">Maximum</span>
                            <span className="font-semibold text-red-500">
                              {stats ? `${stats.temperature.max.toFixed(1)}°C` : 'Unavailable'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-sm">Minimum</span>
                            <span className="font-semibold text-blue-500">
                              {stats ? `${stats.temperature.min.toFixed(1)}°C` : 'Unavailable'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-sm">Recent Direction</span>
                            <span className="font-semibold capitalize">
                              {stats?.temperature.trend ?? 'Unavailable'}
                            </span>
                          </div>
                        </div>

                        <div className="pt-4 border-t">
                          <h4 className="text-sm font-medium mb-1">Observed Window Note</h4>
                          <p className="text-xs text-muted-foreground">
                            Computed from NASA POWER daily T2M (0.5° × 0.625° grid) over the last{' '}
                            {timeRange} days. Compare with the 1991–2020 climatology in the Current
                            Assessment panel above for seasonal anomaly context.
                          </p>
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle>Precipitation Analysis ({selectedDistrict.name})</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2">
                          <div className="flex justify-between">
                            <span className="text-sm">Total Rainfall</span>
                            <span className="font-semibold">
                              {stats ? `${stats.precipitation.total.toFixed(1)} mm` : 'Unavailable'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-sm">Daily Average</span>
                            <span className="font-semibold">
                              {stats
                                ? `${stats.precipitation.average.toFixed(1)} mm/day`
                                : 'Unavailable'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-sm">Rainy Days (&gt;1 mm)</span>
                            <span className="font-semibold">
                              {stats ? stats.precipitation.rainyDays : 'Unavailable'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-sm">Max Daily</span>
                            <span className="font-semibold text-blue-500">
                              {stats ? `${stats.precipitation.max.toFixed(1)} mm` : 'Unavailable'}
                            </span>
                          </div>
                        </div>

                        <div className="pt-4 border-t">
                          <h4 className="text-sm font-medium mb-1">Observed Window Note</h4>
                          <p className="text-xs text-muted-foreground">
                            Derived from NASA POWER PRECTOTCORR (Local Solar Time daily). Refer to
                            the 7-day flood and 30-day drought prediction workflows above for
                            forward-looking estimates.
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid lg:grid-cols-2 gap-6">
                    {tempData && (
                      <TemperatureChart
                        data={tempData}
                        trend={stats?.temperature.trend}
                        chartType={chartType}
                      />
                    )}
                    {precipData && <PrecipitationChart data={precipData} chartType={chartType} />}
                    {humidityData && <HumidityChart data={humidityData} chartType={chartType} />}
                    {windData && <WindChart data={windData} chartType={chartType} />}
                    {solarData && <SolarRadiationChart data={solarData} chartType={chartType} />}
                  </div>
                </TabsContent>

                <TabsContent value="comparison" className="mt-6 space-y-6">
                  {comparisonLoading ? (
                    <Card>
                      <CardContent className="pt-6">
                        <div className="animate-pulse space-y-3">
                          <div className="h-4 bg-muted rounded w-1/2"></div>
                          <div className="h-64 bg-muted rounded"></div>
                        </div>
                      </CardContent>
                    </Card>
                  ) : comparisonData ? (
                    <>
                      <ComparisonChart data={comparisonData} />

                      <Card>
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <CardTitle className="text-base">
                              Five-Province Benchmark Comparison
                            </CardTitle>
                            <Badge variant="outline" className="text-[10px]">
                              NASA POWER · Copernicus DEM · REMA 2018 (separate)
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="border-b text-muted-foreground">
                                  <th className="text-left p-2">District (Province)</th>
                                  <th className="text-right p-2">7d Avg Temp</th>
                                  <th className="text-right p-2">Elevation</th>
                                  <th className="text-right p-2">REMA 2018 Exp.</th>
                                  <th className="text-right p-2">REMA 2018 Vuln.</th>
                                  <th className="text-right p-2">Coordinates</th>
                                </tr>
                              </thead>
                              <tbody>
                                {comparisonData.map((loc, idx) => (
                                  <tr key={idx} className="border-b">
                                    <td className="p-2 font-medium">{loc.location}</td>
                                    <td className="text-right p-2">
                                      {loc.avgTemperature.toFixed(1)}°C
                                    </td>
                                    <td className="text-right p-2">{loc.elevation.toFixed(0)} m</td>
                                    <td className="text-right p-2 font-mono">
                                      {loc.rema2018Exposure.toFixed(3)}
                                    </td>
                                    <td className="text-right p-2 font-mono">
                                      {loc.rema2018Vulnerability.toFixed(3)}
                                    </td>
                                    <td className="text-right p-2 font-mono text-muted-foreground">
                                      {loc.lat.toFixed(3)}, {loc.lon.toFixed(3)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-3">
                            REMA 2018 Table 3.12 exposure and vulnerability columns represent
                            historical district baselines and are displayed separately from recent
                            NASA POWER temperature observations.
                          </p>
                        </CardContent>
                      </Card>
                    </>
                  ) : null}
                </TabsContent>

                <TabsContent value="satellite" className="mt-6">
                  <SatelliteAnalytics
                    lat={selectedDistrict.lat}
                    lon={selectedDistrict.lon}
                    locationName={districtLabel}
                  />
                </TabsContent>

                <TabsContent value="indices" className="mt-6">
                  <ClimateIndicesDashboard />
                </TabsContent>

                <TabsContent value="extreme" className="mt-6">
                  <ExtremeWeatherEvents
                    lat={selectedDistrict.lat}
                    lon={selectedDistrict.lon}
                    locationName={districtLabel}
                  />
                </TabsContent>

                <TabsContent value="scenarios" className="mt-6">
                  <ScenarioAnalysisPanel
                    district={selectedDistrict.name}
                    province={selectedDistrict.province}
                    peakDailyRainMm={locationRisk?.peak ?? null}
                    rain7dMm={locationRisk?.rain7 ?? null}
                    rain30dMm={locationRisk?.rain30 ?? null}
                    normal30dMm={locationRisk?.normal30 ?? null}
                    tempAnomalyC={locationRisk?.anomaly ?? null}
                  />
                </TabsContent>

                <TabsContent value="models" className="mt-6">
                  <ModelPerformancePanel canManage={false} />
                </TabsContent>

                <TabsContent value="national" className="mt-6">
                  <NationalRiskSummaryPanel />
                </TabsContent>

                <TabsContent value="reviews" className="mt-6">
                  <AlertsManagementPanel />
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
