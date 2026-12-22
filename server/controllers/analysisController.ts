import { Response, NextFunction } from 'express';
import { validationResult } from 'express-validator';
import crypto from 'crypto';
import ReportGenerator from '../services/analysis/index.js';
import { saveReport } from '../services/report/report.service.js';
import { AuthenticatedRequest } from '../middlewares/auth.js';
import { ValidationGenerator } from '../services/analysis/validationGenerator.js';
import pdfService from '../services/report/index.js';

// Helper to normalize host prefixes
const normalizeUrl = (url: string): string => {
  let clean = url.trim();
  if (!/^https?:\/\//i.test(clean)) {
    clean = 'https://' + clean;
  }
  return clean;
};

// @desc    Analyze website and compile report
// @route   POST /api/v1/analysis/scan
// @access  Optional Private (Guests allowed)
export const scanWebsite = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: errors.array()[0].msg, errors: errors.array() });
  }

  const { url, includePageSpeed = true, device = 'desktop' } = req.body;
  const targetUrl = normalizeUrl(url);

  console.log(`[Analysis Controller]: Starting concurrent scan pipelines for: ${targetUrl} (includePageSpeed: ${includePageSpeed})`);

  try {
    const startTime = Date.now();

    const reportData = await ReportGenerator.generate(
      targetUrl, 
      req.user ? (req.user.id || req.user._id || null) : null,
      includePageSpeed, device
    );

    const duration = parseFloat(((Date.now() - startTime) / 1000).toFixed(2));
    
    if (reportData.status === 'failed') {
      return res.status(502).json({ success: false, message: 'No scan data was available. Check the URL and try again.' });
    }
    const { validationData: _validationData, ...publicData } = reportData;
    const report = {
      ...publicData,
      duration,
      persisted: false,
      id: crypto.randomUUID() as string,
      createdAt: new Date().toISOString()
    };
    if (req.user) {
      try {
        const saved = await saveReport(req.user._id.toString(), targetUrl, report);
        report.persisted = true;
        report.id = saved.id;
        report.createdAt = saved.createdAt;
      } catch {
        console.warn('[Analysis] Report storage unavailable. Returning a session-only result.');
      }
    }

    if (process.env.GENERATE_QA_REPORTS === 'true' && process.env.NODE_ENV !== 'production') {
      ValidationGenerator.generate(reportData, targetUrl).catch((err: any) => {
        console.error(`[Validation Framework Error]: Failed to generate validation reports - ${err.message}`);
      });
    }

    res.status(200).json({
      success: true,
      duration: `${duration}s`,
      data: { ...report, _id: report.id, created_at: report.createdAt }
    });

  } catch (error) {
    next(error);
  }
};

// @desc    Export an in-memory report directly as PDF
// @route   POST /api/v1/analysis/export-pdf
// @access  Public
export const exportPdfFromReport = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { report } = req.body;
    if (!report || !report.url) {
      return res.status(400).json({ success: false, message: 'Valid report object with url is required' });
    }

    const pdfBuffer = await pdfService.generateReportPdf({
      ...report,
      createdAt: report.createdAt ? new Date(report.createdAt) : new Date()
    } as any);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="perflens-report-${report.url.replace(/[^a-zA-Z0-9]/g, '_')}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
};
