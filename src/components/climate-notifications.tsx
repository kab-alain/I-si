'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Bell, BellOff, AlertCircle, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';

export function ClimateNotifications() {
  const [isEnabled, setIsEnabled] = useState(false);
  const [, setPermission] = useState<NotificationPermission>('default');

  useEffect(() => {
    if ('Notification' in window) {
      setPermission(Notification.permission);
      setIsEnabled(Notification.permission === 'granted');
    }
  }, []);

  const requestPermission = async () => {
    if (!('Notification' in window)) {
      toast.error('This browser does not support notifications');
      return;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);

      if (result === 'granted') {
        setIsEnabled(true);
        showNotification(
          'Climate Alerts Enabled! 🌍',
          'This browser has granted permission for ISI environmental notifications.',
          { tag: 'welcome' }
        );
        toast.success('Notifications enabled!');
      } else {
        toast.error('Notification permission denied');
      }
    } catch (error) {
      console.error('Notification error:', error);
      toast.error('Failed to enable notifications');
    }
  };

  const toggleNotifications = () => {
    if (isEnabled) {
      setIsEnabled(false);
      toast.success('Notifications disabled');
    } else {
      requestPermission();
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {isEnabled ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
          Climate Alerts
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-start gap-3">
          {isEnabled ? (
            <CheckCircle className="h-5 w-5 text-green-500 mt-0.5" />
          ) : (
            <AlertCircle className="h-5 w-5 text-yellow-500 mt-0.5" />
          )}
          <div className="flex-1">
            <p className="text-sm font-medium">
              {isEnabled ? 'Browser permission granted' : 'Browser notifications off'}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {isEnabled
                ? 'Browser permission is available for environmental notifications.'
                : 'Allow this browser to display environmental notifications.'}
            </p>
          </div>
        </div>

        <Button onClick={toggleNotifications} variant={isEnabled ? 'outline' : 'default'} className="w-full">
          {isEnabled ? (
            <>
              <BellOff className="h-4 w-4 mr-2" />
              Disable Alerts
            </>
          ) : (
            <>
              <Bell className="h-4 w-4 mr-2" />
              Enable Alerts
            </>
          )}
        </Button>

        {isEnabled && (
          <div className="space-y-2 pt-2 border-t">
            <p className="text-xs font-medium">Supported Indicative Notification Categories:</p>
            <div className="space-y-1 text-xs text-muted-foreground">
              <p>✓ Analyst-reviewed flood risk indicators</p>
              <p>✓ Analyst-reviewed drought risk indicators</p>
              <p>✓ Current assessment vs experimental prediction labels</p>
              <p className="text-[11px] pt-1">
                Informational research notifications only — consult Meteo Rwanda and national authorities for official forecasts or warnings.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Helper function to show notifications
export function showNotification(
  title: string,
  body: string,
  options?: NotificationOptions
) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, {
      body,
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      ...options,
    });
  }
}

// Auto-monitor and send alerts
