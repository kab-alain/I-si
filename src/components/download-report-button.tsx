'use client';

import { useState } from 'react';
import { Download, FileJson, FileText, Table } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  exportReportCSV,
  exportReportJSON,
  exportReportPDF,
  type ReportData,
  type ReportHazardScope,
} from '@/lib/reports/export-report';
import { useAuthStore } from '@/lib/store/auth-store';
import toast from 'react-hot-toast';

interface DownloadReportButtonProps {
  reportData: ReportData;
  variant?: 'default' | 'outline' | 'ghost';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  className?: string;
}

export function DownloadReportButton({
  reportData,
  variant = 'outline',
  size = 'default',
  className,
}: DownloadReportButtonProps) {
  const [downloading, setDownloading] = useState<'pdf' | 'csv' | 'json' | null>(null);
  const user = useAuthStore((s) => s.user);

  const logDownload = async (format: string) => {
    try {
      await fetch('/api/audit-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: user?.email || 'anonymous',
          action: 'report_download',
          details: `${format} report for ${reportData.location}`,
        }),
      });
    } catch {
      // Non-blocking
    }
  };

  const handleExport = async (format: 'csv' | 'pdf' | 'json') => {
    setDownloading(format);
    try {
      if (format === 'csv') {
        exportReportCSV(reportData);
        toast.success('CSV analytical report downloaded');
      } else if (format === 'json') {
        exportReportJSON(reportData);
        toast.success('JSON analytical summary downloaded');
      } else {
        exportReportPDF(reportData);
        toast.success('Printable PDF report opened');
      }
      await logDownload(format.toUpperCase());
    } catch {
      toast.error('Failed to export report');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className={`flex items-center gap-2 ${className ?? ''}`}>
      <Button
        variant={variant}
        size={size}
        disabled={!!downloading}
        onClick={() => handleExport('pdf')}
      >
        <FileText className="h-4 w-4 mr-2" />
        {downloading === 'pdf' ? 'Exporting…' : 'PDF'}
      </Button>
      <Button
        variant={variant}
        size={size}
        disabled={!!downloading}
        onClick={() => handleExport('csv')}
      >
        <Table className="h-4 w-4 mr-2" />
        {downloading === 'csv' ? 'Exporting…' : 'CSV'}
      </Button>
      <Button
        variant={variant}
        size={size}
        disabled={!!downloading}
        onClick={() => handleExport('json')}
      >
        <FileJson className="h-4 w-4 mr-2" />
        {downloading === 'json' ? 'Exporting…' : 'JSON'}
      </Button>
    </div>
  );
}

/** Compact single-button variant with hazard scope & format selector */
export function DownloadReportIconButton({
  reportData,
  className,
}: {
  reportData: ReportData;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [hazardScope, setHazardScope] = useState<ReportHazardScope>(
    reportData.hazardScope ?? 'combined'
  );
  const user = useAuthStore((s) => s.user);

  const logDownload = async (format: string) => {
    try {
      await fetch('/api/audit-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: user?.email || 'anonymous',
          action: 'report_download',
          details: `${format} (${hazardScope}) report for ${reportData.location}`,
        }),
      });
    } catch {
      // Non-blocking
    }
  };

  const handleExport = async (format: 'csv' | 'pdf' | 'json') => {
    const scopedData: ReportData = { ...reportData, hazardScope };
    try {
      if (format === 'csv') {
        exportReportCSV(scopedData);
        toast.success('CSV analytical report downloaded');
      } else if (format === 'json') {
        exportReportJSON(scopedData);
        toast.success('JSON analytical summary downloaded');
      } else {
        exportReportPDF(scopedData);
        toast.success('Printable PDF report opened');
      }
      await logDownload(format.toUpperCase());
    } catch {
      toast.error('Failed to export report');
    }
    setOpen(false);
  };

  return (
    <div className={`relative ${className ?? ''}`}>
      <Button variant="outline" size="sm" onClick={() => setOpen(!open)}>
        <Download className="h-4 w-4 mr-2" />
        Analytical Report
      </Button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 bg-popover border rounded-md shadow-lg p-2 min-w-[200px] space-y-2">
          <div className="space-y-1">
            <span className="text-[10px] uppercase font-semibold text-muted-foreground px-1">
              Hazard Scope
            </span>
            <div className="grid grid-cols-3 gap-1">
              {(['combined', 'flood', 'drought'] as const).map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setHazardScope(scope)}
                  className={`px-1.5 py-1 text-[11px] rounded border capitalize transition-colors ${
                    hazardScope === scope
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background hover:bg-muted border-border'
                  }`}
                >
                  {scope}
                </button>
              ))}
            </div>
          </div>
          <div className="border-t pt-1 space-y-0.5">
            <button
              type="button"
              className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted rounded flex items-center gap-2"
              onClick={() => handleExport('pdf')}
            >
              <FileText className="h-3.5 w-3.5" /> Printable Report (PDF/HTML)
            </button>
            <button
              type="button"
              className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted rounded flex items-center gap-2"
              onClick={() => handleExport('csv')}
            >
              <Table className="h-3.5 w-3.5" /> Tabular Summary (CSV)
            </button>
            <button
              type="button"
              className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted rounded flex items-center gap-2"
              onClick={() => handleExport('json')}
            >
              <FileJson className="h-3.5 w-3.5" /> Structured Data (JSON)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
