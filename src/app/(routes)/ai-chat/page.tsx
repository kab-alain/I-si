'use client';

import { Navigation } from '@/components/navigation';
import { ClimateChat } from '@/components/climate-chat';
import { AuthGuard } from '@/components/auth-guard';

export default function AIChatPage() {
  return (
    <div className="min-h-screen bg-background">
      <Navigation />

      <AuthGuard>
        <div className="container mx-auto p-6">
          <div className="mb-6">
            <h1 className="text-3xl font-bold mb-2">Climate Intelligence Assistant</h1>
            <p className="text-muted-foreground">
              Ask about available environmental data, current hazard indicators and experimental future estimates in Rwanda. Check the source and analysis date before using an answer for adaptation planning.
            </p>
          </div>

          <div className="h-[calc(100vh-16rem)]">
            <ClimateChat agent="climateAnalyst" />
          </div>
        </div>
      </AuthGuard>
    </div>
  );
}
