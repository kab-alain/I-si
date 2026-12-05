'use client';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Bot, Sparkles, TrendingUp, CloudRain, AlertTriangle, Scale } from 'lucide-react';
import { ClimateChat } from './climate-chat';

interface QuickQuestion {
  question: string;
  icon: typeof TrendingUp;
  category: 'temperature' | 'rainfall' | 'risk' | 'trends';
}

interface InsightsAIHelperProps {
  stats?: {
    temperature?: { average?: number; trend?: string };
    precipitation?: { total?: number };
  } | null;
  currentTimeRange?: number;
  locationName?: string;
}

export function InsightsAIHelper({
  stats,
  currentTimeRange,
  locationName = 'Nyarugenge District, Kigali City',
}: InsightsAIHelperProps) {
  const [showChat, setShowChat] = useState(false);
  const [selectedQuestion, setSelectedQuestion] = useState<string | null>(null);

  const districtShort = locationName.split(',')[0].trim();

  const quickQuestions: QuickQuestion[] = [
    {
      question: `Compare current flood screening vs experimental 7-day flood prediction for ${districtShort}.`,
      icon: Scale,
      category: 'risk',
    },
    {
      question: `Compare current drought screening vs experimental 30-day drought prediction for ${districtShort}.`,
      icon: AlertTriangle,
      category: 'risk',
    },
    {
      question: `Summarize recent rainfall observations and contributing factors for ${districtShort}.`,
      icon: CloudRain,
      category: 'rainfall',
    },
    {
      question: `Explain recent temperature trends in ${districtShort} and list data sources and limitations.`,
      icon: TrendingUp,
      category: 'temperature',
    },
    {
      question: `Explain how REMA 2018 historical vulnerability for ${districtShort} differs from current physical hazard.`,
      icon: Sparkles,
      category: 'trends',
    },
  ];

  const handleQuickQuestion = (question: string) => {
    setShowChat(true);
    setTimeout(() => {
      setSelectedQuestion(question);
    }, 100);
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'temperature':
        return 'bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/30';
      case 'rainfall':
        return 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30';
      case 'risk':
        return 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30';
      case 'trends':
        return 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30';
      default:
        return 'bg-muted text-foreground border-border';
    }
  };

  if (!showChat) {
    return (
      <Card className="shadow-lg">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600">
                <Bot className="h-5 w-5 text-white" />
              </div>
              <div>
                <CardTitle className="text-lg">AI Climate Analyst</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Grounded in live ISI data tools &amp; REMA 2018 context
                </p>
              </div>
            </div>
            <Badge variant="secondary" className="gap-1">
              <Sparkles className="h-3 w-3" />
              AI
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {stats && (
            <div className="bg-muted rounded-lg p-3 text-sm space-y-1">
              <p className="font-medium text-xs">Displayed Snapshot ({districtShort}):</p>
              <ul className="text-xs text-muted-foreground space-y-0.5">
                <li>• Observation Window: Last {currentTimeRange} days (NASA POWER)</li>
                <li>• Avg Temperature: {stats.temperature?.average?.toFixed(1)}°C</li>
                <li>• Total Rainfall: {stats.precipitation?.total?.toFixed(1)} mm</li>
                <li>• Temperature Direction: {stats.temperature?.trend}</li>
              </ul>
            </div>
          )}

          <div>
            <p className="text-sm font-medium mb-2.5 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-purple-600" />
              Grounded Analysis Prompts
            </p>
            <div className="grid grid-cols-1 gap-2">
              {quickQuestions.map((q, idx) => {
                const Icon = q.icon;
                return (
                  <Button
                    key={idx}
                    variant="outline"
                    className={`justify-start text-left h-auto py-2.5 hover:shadow-md transition-all ${getCategoryColor(
                      q.category
                    )} border whitespace-normal`}
                    onClick={() => handleQuickQuestion(q.question)}
                  >
                    <Icon className="h-4 w-4 mr-2 flex-shrink-0" />
                    <span className="text-xs leading-snug">{q.question}</span>
                  </Button>
                );
              })}
            </div>
          </div>

          <Button
            onClick={() => setShowChat(true)}
            className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
          >
            <Bot className="h-4 w-4 mr-2" />
            Ask Custom Question
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-lg h-[620px]">
      <CardContent className="p-0 h-full">
        <div className="relative h-full">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setShowChat(false);
              setSelectedQuestion(null);
            }}
            className="absolute top-2 right-2 z-10"
          >
            Back
          </Button>
          <div className="h-full">
            <ClimateChat agent="climateAnalyst" initialMessage={selectedQuestion || undefined} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
