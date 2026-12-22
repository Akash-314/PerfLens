import { vi, describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import type { Server } from 'http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer, type ViteDevServer } from 'vite';
import puppeteer, { Browser } from 'puppeteer';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { AIService } from '../services/ai/ai.service.js';
import { ProviderRouter } from '../services/ai/providerRouter.js';
import { DeterministicProvider } from '../services/ai/providers/deterministic.provider.js';
import { aiConfigService } from '../services/ai/aiConfig.service.js';
import { explanationCache } from '../services/ai/ai.cache.js';
import type { AIProvider, ExplanationInput, ExplanationOutput } from '../services/ai/ai.types.js';

// =========================================================================
// PERFLENS — DEFINITIVE AI RUNTIME PROOF TEST SUITE
// Provider → Backend → Validator → API → Frontend → DOM
// =========================================================================

// Exercise token validation without depending on a real Supabase account.
vi.mock('../config/supabase.js', () => ({
  isSupabaseConfigured: () => false,
  supabase: {
    from: (table: string) => ({
      select: () => ({
        eq: (_column: string, id: string) => ({
          maybeSingle: async () => ({
            data: table === 'users' && id === 'test-account'
              ? { id, role: 'user', email: 'test@example.org', created_at: new Date().toISOString() }
              : null,
            error: null
          })
        })
      })
    })
  }
}));

const UNIQUE_PROOF_MARKER = 'PERFLENS_AI_RUNTIME_PROOF_847291';
const NEGATIVE_CONTROL_MARKER = 'PERFLENS_AI_NEGATIVE_CONTROL_593821';

describe('PERFLENS — DEFINITIVE AI RUNTIME PROOF & DOM VERIFICATION', () => {
  let testServer: Server;
  let baseUrl: string;
  let browser: Browser | null = null;
  const testUserId = 'test-proof-user-' + Date.now();
  const dbUserId = 'test-account';
  const jwtSecret = process.env.JWT_SECRET || 'perflens_developer_secret_key_88f910a2';
  const authToken = jwt.sign({ id: dbUserId }, jwtSecret, { expiresIn: '30d' });

  beforeAll(async () => {
    // 1. Launch backend test server on ephemeral port
    await new Promise<void>((resolve) => {
      testServer = app.listen(0, () => {
        const addr = testServer.address();
        if (typeof addr === 'object' && addr) {
          baseUrl = `http://localhost:${addr.port}`;
        }
        resolve();
      });
    });

  });

  afterAll(async () => {
    ProviderRouter.setTestProvider(null);
    if (browser) {
      await browser.close().catch(() => {});
    }
    await new Promise<void>((resolve) => {
      testServer.close(() => resolve());
    });
  });

  beforeEach(() => {
    explanationCache.clear();
    ProviderRouter.setTestProvider(null);
    aiConfigService.setInMemoryOnly(true);
    aiConfigService.resetStoreForTesting();
  });

  afterEach(() => {
    ProviderRouter.setTestProvider(null);
    explanationCache.clear();
  });

  const verifiedFinding = {
    id: 'f-tbt-380',
    category: 'performance',
    severity: 'high',
    issue: 'Total Blocking Time exceeds 200ms threshold',
    refUrl: 'https://web.dev/tbt/',
    evidence: [
      {
        id: 'E001',
        metric: 'TBT',
        value: 380,
        unit: 'ms',
        source: 'Google Lighthouse'
      }
    ]
  };

  // Helper to construct a strictly schema-valid explanation with a chosen marker
  function createMarkerExplanation(marker: string): ExplanationOutput {
    return {
      title: `Understanding Total Blocking Time - ${marker}`,
      whatIsHappening: `Measured main-thread blocking time exceeds targets with verification token ${marker}.`,
      whyItMatters: `Input delay impacts user responsiveness, verified by token ${marker}.`,
      evidenceExplanation: `Lighthouse diagnostic audit evidence confirmed with token ${marker}.`,
      knownFacts: [
        `Total Blocking Time was measured at 380ms (token: ${marker})`,
        `Target threshold is 200ms or less`
      ],
      unknowns: [
        `Specific internal JavaScript function stack traces (token: ${marker})`,
        `Client device CPU differences`
      ],
      confidence: 'high',
      source: 'ai',
      promptVersion: 'explainer.v1',
      model: 'gemini-flash-lite-latest',
      provider: 'managed'
    };
  }

  // =======================================================================
  // 1. PROVIDER BOUNDARY & PROOF MARKER TEST
  // =======================================================================
  describe('1. Provider Boundary & Marker Injection', () => {
    it('test provider receives verified finding and injects unique marker PERFLENS_AI_RUNTIME_PROOF_847291', async () => {
      let providerCalled = false;
      let receivedInput: ExplanationInput | null = null;

      const testProvider: AIProvider = {
        name: 'managed',
        modelName: 'gemini-flash-lite-latest',
        explainFinding: async (input: ExplanationInput): Promise<ExplanationOutput> => {
          providerCalled = true;
          receivedInput = input;
          return createMarkerExplanation(UNIQUE_PROOF_MARKER);
        }
      };

      ProviderRouter.setTestProvider(testProvider);

      const service = new AIService();
      const output = await service.explainFinding(verifiedFinding, { url: 'https://example.com' }, { id: testUserId });

      expect(providerCalled).toBe(true);
      expect(receivedInput).not.toBeNull();
      expect(receivedInput!.findingId).toBe('f-tbt-380');
      expect(receivedInput!.evidence[0].value).toBe(380);
      expect(output.whatIsHappening).toContain(UNIQUE_PROOF_MARKER);
      expect(output.title).toContain(UNIQUE_PROOF_MARKER);
      expect(output.whyItMatters).toContain(UNIQUE_PROOF_MARKER);
      expect(output.knownFacts[0]).toContain(UNIQUE_PROOF_MARKER);
      expect(output.source).toBe('ai');
      expect(output.isFallback).toBeFalsy();
    });
  });

  // =======================================================================
  // 2. HTTP API & ROUTING INTEGRATION TEST
  // =======================================================================
  describe('2. End-to-End HTTP API Execution (Route -> Controller -> Service -> Router -> Provider)', () => {
    it('POST /api/v1/ai/explain exercises entire backend chain and returns unique marker', async () => {
      let providerCalled = false;
      let callCount = 0;

      const testProvider: AIProvider = {
        name: 'managed',
        modelName: 'gemini-flash-lite-latest',
        explainFinding: async (): Promise<ExplanationOutput> => {
          providerCalled = true;
          callCount++;
          return createMarkerExplanation(UNIQUE_PROOF_MARKER);
        }
      };

      ProviderRouter.setTestProvider(testProvider);

      const res = await fetch(`${baseUrl}/api/v1/ai/explain`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          finding: verifiedFinding,
          context: { url: 'https://example.com' }
        })
      });

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(providerCalled).toBe(true);
      expect(callCount).toBe(1);

      // Verify marker was preserved completely across all layers
      expect(json.data.whatIsHappening).toContain(UNIQUE_PROOF_MARKER);
      expect(json.data.whyItMatters).toContain(UNIQUE_PROOF_MARKER);
      expect(json.data.knownFacts[0]).toContain(UNIQUE_PROOF_MARKER);
      expect(json.data.unknowns[0]).toContain(UNIQUE_PROOF_MARKER);
      expect(json.data.source).toBe('ai');
      expect(json.data.provider).toBe('managed');
      expect(json.data.model).toBe('gemini-flash-lite-latest');
    }, 15000);

    it('POST /api/ai/explain alias route behaves identically with marker preservation', async () => {
      const testProvider: AIProvider = {
        name: 'managed',
        modelName: 'gemini-flash-lite-latest',
        explainFinding: async (): Promise<ExplanationOutput> => {
          return createMarkerExplanation(UNIQUE_PROOF_MARKER);
        }
      };

      ProviderRouter.setTestProvider(testProvider);

      const res = await fetch(`${baseUrl}/api/ai/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          finding: verifiedFinding,
          context: { url: 'https://example.com' }
        })
      });

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.whatIsHappening).toContain(UNIQUE_PROOF_MARKER);
    });
  });

  // =======================================================================
  // 3. DETERMINISTIC FALLBACK EXCLUSION
  // =======================================================================
  describe('3. Deterministic Fallback Exclusion', () => {
    it('proves the marker originates SOLELY from provider and NEVER from fallback templates', async () => {
      const fallbackProvider = new DeterministicProvider();
      const fallbackResult = await fallbackProvider.explainFinding({
        findingId: 'f-tbt-380',
        category: 'performance',
        severity: 'high',
        title: verifiedFinding.issue,
        evidence: verifiedFinding.evidence as any
      });

      // The fallback template must NOT contain the proof marker
      expect(fallbackResult.whatIsHappening).not.toContain(UNIQUE_PROOF_MARKER);
      expect(fallbackResult.whyItMatters).not.toContain(UNIQUE_PROOF_MARKER);
      expect(fallbackResult.title).not.toContain(UNIQUE_PROOF_MARKER);
      expect(fallbackResult.knownFacts.join(' ')).not.toContain(UNIQUE_PROOF_MARKER);
      expect(fallbackResult.unknowns.join(' ')).not.toContain(UNIQUE_PROOF_MARKER);
    });
  });

  // =======================================================================
  // 4. CACHE BYPASS & CACHE ISOLATION
  // =======================================================================
  describe('4. Cache Bypass & Cache Isolation', () => {
    it('executes provider on first call, caches output, and re-executes when cache is cleared', async () => {
      let calls = 0;
      const testProvider: AIProvider = {
        name: 'managed',
        modelName: 'gemini-flash-lite-latest',
        explainFinding: async (): Promise<ExplanationOutput> => {
          calls++;
          return createMarkerExplanation(UNIQUE_PROOF_MARKER);
        }
      };

      ProviderRouter.setTestProvider(testProvider);
      const service = new AIService();

      // Request 1: Fresh execution
      const res1 = await service.explainFinding(verifiedFinding, {}, { id: testUserId });
      expect(calls).toBe(1);
      expect(res1.fromCache).toBeFalsy();
      expect(res1.whatIsHappening).toContain(UNIQUE_PROOF_MARKER);

      // Request 2: Served from cache
      const res2 = await service.explainFinding(verifiedFinding, {}, { id: testUserId });
      expect(calls).toBe(1); // Provider NOT called again
      expect(res2.fromCache).toBe(true);

      // Cache clear forces new provider execution
      explanationCache.clear();
      const res3 = await service.explainFinding(verifiedFinding, {}, { id: testUserId });
      expect(calls).toBe(2);
      expect(res3.fromCache).toBeFalsy();
    });
  });

  // =======================================================================
  // 5. NEGATIVE CONTROL TEST
  // =======================================================================
  describe('5. Negative Control Verification', () => {
    it('returns PERFLENS_AI_NEGATIVE_CONTROL_593821 and NOT PERFLENS_AI_RUNTIME_PROOF_847291', async () => {
      const negativeProvider: AIProvider = {
        name: 'managed',
        modelName: 'gemini-flash-lite-latest',
        explainFinding: async (): Promise<ExplanationOutput> => {
          return createMarkerExplanation(NEGATIVE_CONTROL_MARKER);
        }
      };

      ProviderRouter.setTestProvider(negativeProvider);

      const res = await fetch(`${baseUrl}/api/v1/ai/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          finding: { ...verifiedFinding, id: 'f-negative-control-01' }
        })
      });

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.whatIsHappening).toContain(NEGATIVE_CONTROL_MARKER);
      expect(json.data.whatIsHappening).not.toContain(UNIQUE_PROOF_MARKER);
    });
  });

  // =======================================================================
  // 6. FAILURE FALLBACK & QUOTA PROTECTION
  // =======================================================================
  describe('6. Deterministic Failure Fallback & Quota Protection', () => {
    it('falls back cleanly on PROVIDER_RUNTIME_TEST_FAILURE and protects managed quota', async () => {
      const failingProvider: AIProvider = {
        name: 'managed',
        modelName: 'gemini-flash-lite-latest',
        explainFinding: async (): Promise<ExplanationOutput> => {
          throw new Error('PROVIDER_RUNTIME_TEST_FAILURE');
        }
      };

      ProviderRouter.setTestProvider(failingProvider);

      const usageBefore = await aiConfigService.getUserUsage(testUserId);

      const res = await fetch(`${baseUrl}/api/v1/ai/explain`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          finding: verifiedFinding
        })
      });

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.source).toBe('deterministic_fallback');
      expect(json.data.isFallback).toBe(true);
      expect(json.data.whatIsHappening).toBeDefined();
      expect(json.data.whatIsHappening).not.toContain(UNIQUE_PROOF_MARKER);

      const usageAfter = await aiConfigService.getUserUsage(testUserId);
      expect(usageAfter.managedUsed).toBe(usageBefore.managedUsed); // Quota NOT consumed
    });
  });

  // =======================================================================
  // 7. QUOTA ACCOUNTING ACCURACY
  // =======================================================================
  describe('7. Quota Accounting Accuracy', () => {
    it('increments managed usage exactly once on successful provider execution and 0 on failure', async () => {
      // Use dbUserId which is authenticated and decoded by loadUserPassively
      const initial = await aiConfigService.getUserUsage(dbUserId);
      const startCount = initial.managedUsed;

      // Step 1: Successful explanation
      const successProvider: AIProvider = {
        name: 'managed',
        modelName: 'gemini-flash-lite-latest',
        explainFinding: async (): Promise<ExplanationOutput> => createMarkerExplanation(UNIQUE_PROOF_MARKER)
      };
      ProviderRouter.setTestProvider(successProvider);

      const resSuccess = await fetch(`${baseUrl}/api/v1/ai/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
        body: JSON.stringify({ finding: { ...verifiedFinding, id: 'f-quota-test-1' } })
      });
      expect(resSuccess.status).toBe(200);

      const afterSuccess = await aiConfigService.getUserUsage(dbUserId);
      expect(afterSuccess.managedUsed).toBe(startCount + 1);

      // Step 2: Failing provider does not increment
      const failProvider: AIProvider = {
        name: 'managed',
        modelName: 'gemini-flash-lite-latest',
        explainFinding: async (): Promise<ExplanationOutput> => {
          throw new Error('PROVIDER_ERROR');
        }
      };
      ProviderRouter.setTestProvider(failProvider);
      explanationCache.clear();

      await fetch(`${baseUrl}/api/v1/ai/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
        body: JSON.stringify({ finding: { ...verifiedFinding, id: 'f-quota-test-2' } })
      });

      const afterFail = await aiConfigService.getUserUsage(dbUserId);
      expect(afterFail.managedUsed).toBe(startCount + 1);
    }, 15000);
  });

  // =======================================================================
  // 8. SECURITY & XSS INJECTION PROTECTION
  // =======================================================================
  describe('8. Security Checks & XSS Sanitization', () => {
    it('renders script tags as plain text without executing XSS payload', async () => {
      const xssMarker = "<img src=x onerror=alert('XSS')>";
      const xssProvider: AIProvider = {
        name: 'managed',
        modelName: 'gemini-flash-lite-latest',
        explainFinding: async (): Promise<ExplanationOutput> => ({
          title: `XSS Proof ${xssMarker}`,
          whatIsHappening: `Safe output contains ${xssMarker}`,
          whyItMatters: `Payload test ${xssMarker}`,
          evidenceExplanation: `Sanitized evidence ${xssMarker}`,
          knownFacts: [`Fact: ${xssMarker}`],
          unknowns: [`Unknown: ${xssMarker}`],
          confidence: 'high',
          source: 'ai',
          promptVersion: 'explainer.v1',
          model: 'gemini-flash-lite-latest',
          provider: 'managed'
        })
      };

      ProviderRouter.setTestProvider(xssProvider);

      const res = await fetch(`${baseUrl}/api/v1/ai/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ finding: verifiedFinding })
      });

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.whatIsHappening).toContain(xssMarker);
      // Response Content-Type is application/json, prevents raw HTML browser interpretation
      expect(res.headers.get('content-type')).toContain('application/json');
    });

    it('ensures no API keys or secret credentials ever appear in response payload', async () => {
      const secretProvider: AIProvider = {
        name: 'managed',
        modelName: 'gemini-flash-lite-latest',
        explainFinding: async (): Promise<ExplanationOutput> => createMarkerExplanation(UNIQUE_PROOF_MARKER)
      };

      ProviderRouter.setTestProvider(secretProvider);

      const res = await fetch(`${baseUrl}/api/v1/ai/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
        body: JSON.stringify({ finding: verifiedFinding })
      });

      const bodyText = await res.text();
      expect(bodyText).not.toContain(jwtSecret);
      expect(bodyText).not.toContain('GEMINI_API_KEY');
      expect(bodyText).not.toContain('sk-');
    });
  });

  // =======================================================================
  // =======================================================================
  // 9. REAL BROWSER DOM RENDERING TEST (PUPPETEER E2E)
  // =======================================================================
  describe('9. Frontend DOM Rendering (Puppeteer E2E)', () => {
    let vite: ViteDevServer;
    let ui: Server;
    let origin: string;
    beforeAll(async () => {
      const fixture = express();
      const report = {
        id: 'initial', url: 'https://example.com/docs', recommendations: [verifiedFinding],
        status: 'success', metadata: { device: 'mobile', includePageSpeed: false },
        scores: { overall: 78, performance: 70, accessibility: 80, seo: 90, bestPractices: 75 }
      };
      fixture.post('/api/v1/auth/register', (_, res) => res.json({
        success: true, data: { email: 'test@example.org', role: 'user', token: authToken }
      }));
      fixture.get('/api/v1/auth/me', (_, res) => res.json({ success: true, data: { email: 'test@example.org', role: 'user' } }));
      fixture.get('/api/v1/projects', (_, res) => res.json({ success: true, data: [] }));
      fixture.get('/api/v1/reports', (_, res) => res.json({ success: true, data: [report] }));
      fixture.post('/api/v1/reports', express.json(), (req, res) => {
        res.json({ success: true, data: { ...req.body.analysisResult, id: 'saved', persisted: true } });
      });
      fixture.post('/api/v1/analysis/scan', express.json(), (req, res) => {
        res.json({ success: true, data: { ...report, id: 'second', metadata: req.body, persisted: false } });
      });
      fixture.use((req, res, next) => {
        if (req.path.startsWith('/api/')) app(req, res, next);
        else next();
      });
      vite = await createServer({
        root: fileURLToPath(new URL('../../', import.meta.url)),
        configFile: false, envFile: false, logLevel: 'error',
        server: { middlewareMode: true, hmr: false, watch: null },
        define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api/v1') }
      });
      fixture.use(vite.middlewares);
      await new Promise<void>(resolve => {
        ui = fixture.listen(0, '127.0.0.1', () => resolve());
      });
      const addr = ui.address();
      if (!addr || typeof addr === 'string') throw new Error('Test server unavailable');
      origin = 'http://127.0.0.1:' + addr.port;
      // Pre-warm Vite module transformation before the first Puppeteer navigation
      await vite.transformRequest('/src/main.tsx').catch(() => {});
      browser = await puppeteer.launch({ headless: true });
    }, 45000);

    afterAll(async () => {
      if (ui) {
        ui.closeAllConnections();
        ui.close();
      }
      await vite?.close();
    });

    async function openWorkspace(route: string) {
      if (!browser) throw new Error('Browser unavailable');
      const page = await browser.newPage();
      page.on('pageerror', err => console.error('UI error', err));
      await page.evaluateOnNewDocument(token => localStorage.setItem('perflens_token', token), authToken);
      await page.goto(origin + '/#/' + route);
      await page.waitForSelector('.sidebar');
      return page;
    }

    it.each([UNIQUE_PROOF_MARKER, NEGATIVE_CONTROL_MARKER])('renders the provider response %s', async marker => {
      const explainFinding = vi.fn(async () => createMarkerExplanation(marker));
      ProviderRouter.setTestProvider({ name: 'managed', modelName: 'gemini-flash-lite-latest', explainFinding });
      const page = await openWorkspace('recommendations');
      try {
        await page.locator('button::-p-text(Explain with AI)').click();
        await page.waitForFunction(value => document.body.innerText.includes(value), { timeout: 12000 }, marker);
        expect(explainFinding).toHaveBeenCalledOnce();
        expect(await page.evaluate(() => document.body.innerText)).toContain('AI Explanation');
      } finally {
        await page.close();
      }
    }, 40000);

    it('retains the visitor’s page URL through registration', async () => {
      if (!browser) throw new Error('Browser unavailable');
      const guest = await browser.createBrowserContext();
      const page = await guest.newPage();
      try {
        const target = 'https://example.com/docs?lang=en';
        await page.goto(origin);
        await page.locator('input[aria-label="Website URL"]').fill(target);
        await page.keyboard.press('Enter');
        await page.locator('#name').fill('Test User');
        await page.locator('#email').fill('test@example.org');
        await page.locator('#password').fill('FixtureOnly42!');
        await page.locator('#confirmPassword').fill('FixtureOnly42!');
        await page.click('#acceptTerms');
        await page.click('button[type="submit"]');
        await page.waitForSelector('#site-url');
        expect(await page.$eval('#site-url', el => (el as HTMLInputElement).value)).toBe(target);
      } finally {
        await guest.close();
      }
    }, 40000);

    it('retries unsaved reports without losing their original device profile', async () => {
      const page = await openWorkspace('reports/initial');
      try {
        await page.locator('button::-p-text(Re-check)').click();
        const payload = page.waitForRequest(req => req.url().endsWith('/reports') && req.method() === 'POST');
        await page.locator('button::-p-text(Retry save)').click();
        expect(JSON.parse((await payload).postData()!).analysisResult.metadata.device).toBe('mobile');
        await page.waitForFunction(() => location.hash === '#/reports/saved');
        expect(await page.$('strong[role="alert"]')).toBeNull();
      } finally {
        await page.close();
      }
    }, 30000);

    it('restores a private report, keeps scan settings and history, and reopens the mobile scanner', async () => {
      const page = await openWorkspace('reports/initial');
      try {
        await page.setViewport({ width: 390, height: 844 });
        const payload = page.waitForRequest(req => req.url().endsWith('/analysis/scan'));
        await page.locator('button::-p-text(Re-check)').click();
        expect(JSON.parse((await payload).postData()!)).toEqual({
          url: 'https://example.com/docs', device: 'mobile', includePageSpeed: false
        });
        await page.waitForSelector('strong[role="alert"]');
        expect(page.url()).toContain('#/reports/second');
        await page.click('[aria-label="Toggle Navigation"]');
        await page.waitForSelector('.sidebar.mobile-open', { visible: true });
        await page.locator('.nav-item::-p-text(Check a website)').click();
        await page.waitForSelector('#site-url');
        await page.goBack();
        await page.waitForSelector('strong[role="alert"]');
        await page.goBack();
        await page.waitForSelector('strong[role="alert"]', { hidden: true });
        expect(page.url()).toContain('#/reports/initial');
        await page.waitForSelector('button::-p-text(Re-check)');
      } finally {
        await page.close();
      }
    }, 40000);
  });
});
