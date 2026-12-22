import { Page } from 'puppeteer';
import axios from 'axios';
import { URL } from 'url';
import { validateUrlSsrfAsync } from '../security/ssrfValidator.js';

/**
 * Scrapes metadata components from active DOM context
 * @param {Page} page - Target puppeteer page instance
 * @param {string} initialUrl - Initial scanner destination URL
 * @returns {Promise<object>} - Normalized metadata attributes
 */
export const extractMetadata = async (page: Page, initialUrl: string) => {
  const title = await page.title();
  const redirectUrl = page.url();

  const metaDescription = await page.evaluate(() => {
    const meta = document.querySelector('meta[name="description"]');
    return meta ? meta.getAttribute('content') || '' : '';
  });

  const language = await page.evaluate(() => {
    return document.documentElement.lang || 'en';
  });

  const domNodesCount = await page.evaluate(() => {
    return document.getElementsByTagName('*').length;
  });

  const faviconUrl = await page.evaluate(() => {
    const link = document.querySelector('link[rel*="icon"]');
    if (link) {
      const href = link.getAttribute('href') || '';
      if (/^https?:\/\//i.test(href)) return href;
      return href.startsWith('/') ? href : '/' + href;
    }
    return '/favicon.ico';
  });

  const manifestUrl = await page.evaluate(() => {
    const link = document.querySelector('link[rel="manifest"]');
    return link ? link.getAttribute('href') || null : null;
  });

  // Calculate DOM content size weight
  const htmlContent = await page.content();
  const htmlSizeKb = parseFloat((Buffer.byteLength(htmlContent, 'utf8') / 1024).toFixed(1));

  const inlineCSSCount = await page.evaluate(() => {
    return document.querySelectorAll('style').length;
  });

  // Passive check robots.txt and sitemap.xml targets (guarded against redirect SSRF)
  let hasRobotsTxt = false;
  let hasSitemapXml = false;

  try {
    const parsed = new URL(redirectUrl);
    const origin = parsed.origin;
    const ssrf = await validateUrlSsrfAsync(origin);
    if (ssrf.safe) {
      const [robotsCheck, sitemapCheck] = await Promise.all([
        axios.get(`${origin}/robots.txt`, { timeout: 3000, maxRedirects: 0, validateStatus: () => true }).catch(() => null),
        axios.get(`${origin}/sitemap.xml`, { timeout: 3000, maxRedirects: 0, validateStatus: () => true }).catch(() => null)
      ]);
      hasRobotsTxt = robotsCheck?.status === 200;
      hasSitemapXml = sitemapCheck?.status === 200;
    }
  } catch {
    // Suppress errors, default false
  }

  return {
    title,
    url: initialUrl.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0],
    redirectUrl,
    metaDescription,
    language,
    viewport: { width: page.viewport()?.width ?? 0, height: page.viewport()?.height ?? 0 },
    htmlSizeKb,
    domNodesCount,
    faviconUrl,
    manifestUrl,
    hasRobotsTxt,
    hasSitemapXml,
    inlineCSSCount
  };
};
