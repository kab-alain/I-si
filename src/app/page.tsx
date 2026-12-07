import Link from 'next/link';
import { Map, BarChart3, Shield, Globe, ArrowRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Navigation } from '@/components/navigation';
import { HeroSection } from '@/components/hero-section';
import { AIRiskPredictor } from '@/components/ai-risk-predictor';
import { ClimateNotifications } from '@/components/climate-notifications';
import { SiteFooter } from '@/components/site-footer';

export default function Home() {
  return (
    <div className="min-h-screen dark:text-white">
      <Navigation />

      {/* Hero Section */}
      <HeroSection />
      <section className="py-12 px-4">
        <div className="container mx-auto">
          <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            <AIRiskPredictor />
            <ClimateNotifications />
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 px-4 bg-muted/50">
        <div className="container mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Environmental monitoring and analysis
            </h2>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Explore the evidence behind environmental planning decisions in Rwanda.
            </p>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card>
              <CardHeader>
                <Map className="h-8 w-8 text-primary mb-2" />
                <CardTitle>Interactive Maps</CardTitle>
                <CardDescription>
                  View imagery, environmental indicators and location-specific analyses.
                </CardDescription>
              </CardHeader>
            </Card>
            
            <Card>
              <CardHeader>
                <BarChart3 className="h-8 w-8 text-primary mb-2" />
                <CardTitle>Risk Analytics</CardTitle>
                <CardDescription>
                  Examine current hazard indicators and experimental flood and drought predictions.
                </CardDescription>
              </CardHeader>
            </Card>
            
            <Card>
              <CardHeader>
                <Shield className="h-8 w-8 text-primary mb-2" />
                <CardTitle>Environmental notifications</CardTitle>
                <CardDescription>
                  Review indicative environmental risk information and notification preferences.
                </CardDescription>
              </CardHeader>
            </Card>
            
            <Card>
              <CardHeader>
                <Globe className="h-8 w-8 text-primary mb-2" />
                <CardTitle>Satellite Data</CardTitle>
                <CardDescription>
                  Explore available provider imagery and the sources used in analysis.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </div>
      </section>

      {/* Data Sources Section */}
      <section className="py-20 px-4">
        <div className="container mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Environmental data sources
            </h2>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Source coverage, observation dates and access vary by product.
            </p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-8">
            <Card>
              <CardHeader>
                <CardTitle>NASA POWER</CardTitle>
                <CardDescription>
                  Precipitation, temperature, and solar radiation data
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Gridded meteorological estimates for historical comparisons.
                </p>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader>
                <CardTitle>CHIRPS</CardTitle>
                <CardDescription>
                  Climate Hazards Group InfraRed Precipitation
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  A candidate rainfall source. Availability depends on the ClimateSERV integration.
                </p>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader>
                <CardTitle>Sentinel Hub</CardTitle>
                <CardDescription>
                  NDVI and vegetation health monitoring
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Earth observation data for vegetation stress and health assessment.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-4 bg-primary text-primary-foreground">
        <div className="container mx-auto text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">
            Ready to Explore Climate Risks?
          </h2>
          <p className="text-xl mb-8 max-w-2xl mx-auto opacity-90">
            Start exploring interactive maps and insights to understand climate patterns in Rwanda.
          </p>
          <Button asChild size="lg" variant="secondary" className="text-lg px-8">
            <Link href="/map">
              Get Started
              <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
          </Button>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
