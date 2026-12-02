import { lookup } from 'node:dns/promises';
import type { LookupAddress, LookupOptions } from 'node:dns';
import * as http from 'node:http';
import * as https from 'node:https';
import { isIP } from 'node:net';
import { load } from 'cheerio';
import { XMLParser } from 'fast-xml-parser';
import ipaddr from 'ipaddr.js';

const MAX_PAGES = 50;
const MAX_RESPONSE_BYTES = 1_000_000;
const MAX_CRAWLED_CHARACTERS = 200_000;
const MAX_REDIRECTS = 3;
const MAX_SITEMAPS = 5;
const REQUEST_TIMEOUT_MS = 10_000;

interface FetchResult {
  url: URL;
  body: string;
  contentType: string;
}

interface PageContent {
  title: string;
  text: string;
  links: URL[];
}

type PinnedLookupFunction = (
  hostname: string,
  options: LookupOptions,
  callback: (
    error: NodeJS.ErrnoException | null,
    address: string | LookupAddress[],
    family?: number
  ) => void
) => void;

function createRequestError(message: string, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function parsePublicUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw createRequestError('URL không hợp lệ');
  }

  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.username ||
    url.password
  ) {
    throw createRequestError('Chỉ chấp nhận URL HTTP/HTTPS công khai');
  }

  if (
    (url.protocol === 'http:' && url.port && url.port !== '80') ||
    (url.protocol === 'https:' && url.port && url.port !== '443')
  ) {
    throw createRequestError('Crawler chỉ hỗ trợ cổng HTTP/HTTPS mặc định');
  }

  url.hash = '';
  return url;
}

export function isPublicIpAddress(address: string): boolean {
  try {
    const parsed = ipaddr.parse(address);
    return parsed.range() === 'unicast';
  } catch {
    return false;
  }
}

async function resolvePublicAddress(hostname: string): Promise<LookupAddress> {
  const host = hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host)
    ? [{ address: host, family: isIP(host) }]
    : await lookup(host, { all: true, verbatim: true });

  if (addresses.length === 0 || addresses.some(({ address }) => !isPublicIpAddress(address))) {
    throw createRequestError('URL trỏ tới địa chỉ IP không công khai', 403);
  }

  return addresses[0];
}

export async function validateWebsiteUrl(rawUrl: string): Promise<URL> {
  const url = parsePublicUrl(rawUrl);
  await resolvePublicAddress(url.hostname);
  return url;
}

function requestPinnedUrl(url: URL, address: LookupAddress): Promise<FetchResult & { status: number; location?: string }> {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === 'https:' ? https : http;
    const pinnedLookup: PinnedLookupFunction = (_hostname, options, callback) => {
      if (options && 'all' in options && options.all) {
        callback(null, [address]);
      } else {
        callback(null, address.address, address.family);
      }
    };

    const request = transport.request(
      url,
      {
        method: 'GET',
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml,text/xml;q=0.9',
          'Accept-Encoding': 'identity',
          'User-Agent': 'BotFlowCrawler/1.0',
        },
        lookup: pinnedLookup,
      },
      (response) => {
        const contentLength = Number(response.headers['content-length'] ?? 0);
        if (contentLength > MAX_RESPONSE_BYTES) {
          response.destroy(createRequestError('Trang web vượt giới hạn kích thước cho phép', 413));
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        response.on('data', (chunk: Buffer | string) => {
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          totalBytes += buffer.length;
          if (totalBytes > MAX_RESPONSE_BYTES) {
            response.destroy(createRequestError('Trang web vượt giới hạn kích thước cho phép', 413));
            return;
          }
          chunks.push(buffer);
        });
        response.on('error', reject);
        response.on('end', () => {
          resolve({
            url,
            body: Buffer.concat(chunks).toString('utf8'),
            contentType: response.headers['content-type']?.toLowerCase() ?? '',
            status: response.statusCode ?? 0,
            location: response.headers.location,
          });
        });
      }
    );

    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.destroy(new Error('Timeout khi tải trang web'));
    });
    request.on('error', reject);
    request.end();
  });
}

async function fetchPublicUrl(rawUrl: string, originalUrl: URL): Promise<FetchResult> {
  let url = parsePublicUrl(rawUrl);

  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    if (
      url.hostname.toLowerCase() !== originalUrl.hostname.toLowerCase() ||
      url.port !== originalUrl.port ||
      (originalUrl.protocol === 'https:' && url.protocol !== 'https:')
    ) {
      throw createRequestError('Không cho phép chuyển hướng sang domain hoặc cổng khác', 403);
    }

    const address = await resolvePublicAddress(url.hostname);
    const response = await requestPinnedUrl(url, address);

    if (response.status >= 300 && response.status < 400) {
      if (!response.location || redirects === MAX_REDIRECTS) {
        throw createRequestError('Quá nhiều lần chuyển hướng từ URL nguồn');
      }
      url = parsePublicUrl(new URL(response.location, url).toString());
      continue;
    }

    if (response.status < 200 || response.status >= 300) {
      throw createRequestError(`Website trả về HTTP ${response.status}`);
    }

    return {
      url: response.url,
      body: response.body,
      contentType: response.contentType,
    };
  }

  throw createRequestError('Không thể tải URL nguồn');
}

function isSitemapResponse(response: FetchResult): boolean {
  return (
    response.url.pathname.toLowerCase().endsWith('.xml') ||
    response.contentType.includes('application/xml') ||
    response.contentType.includes('text/xml')
  );
}

function isHtmlResponse(response: FetchResult): boolean {
  return (
    response.contentType.includes('text/html') ||
    response.contentType.includes('application/xhtml+xml')
  );
}

export function extractPageContent(html: string, pageUrl: URL): PageContent {
  const $ = load(html);
  const title = $('title').first().text().replace(/\s+/g, ' ').trim();
  $('script, style, noscript, svg, nav, footer, header').remove();

  const text = ($('body').text() || $.root().text()).replace(/\s+/g, ' ').trim();
  const links: URL[] = [];

  $('a[href]').each((_index, element) => {
    const href = $(element).attr('href');
    if (!href) return;

    try {
      const link = new URL(href, pageUrl);
      link.hash = '';
      if (
        (link.protocol === 'http:' || link.protocol === 'https:') &&
        link.origin === pageUrl.origin &&
        !link.username &&
        !link.password
      ) {
        links.push(link);
      }
    } catch {
      return;
    }
  });

  return { title, text, links };
}

function getArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function getLocations(value: unknown): string[] {
  return getArray(value).flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null || !('loc' in entry)) return [];
    const location = entry.loc;
    return typeof location === 'string' ? [location.trim()] : [];
  });
}

export function parseSitemap(xml: string): { pages: string[]; sitemaps: string[] } {
  const parser = new XMLParser({ ignoreAttributes: true, trimValues: true });
  const parsed = parser.parse(xml) as Record<string, unknown>;

  if (typeof parsed.urlset === 'object' && parsed.urlset !== null) {
    const urlset = parsed.urlset as Record<string, unknown>;
    return { pages: getLocations(urlset.url), sitemaps: [] };
  }

  if (typeof parsed.sitemapindex === 'object' && parsed.sitemapindex !== null) {
    const sitemapindex = parsed.sitemapindex as Record<string, unknown>;
    return { pages: [], sitemaps: getLocations(sitemapindex.sitemap) };
  }

  return { pages: [], sitemaps: [] };
}

function sameOriginUrl(rawUrl: string, origin: string): URL | null {
  try {
    const url = parsePublicUrl(rawUrl);
    return url.origin === origin ? url : null;
  } catch {
    return null;
  }
}

async function collectSitemapPages(
  startUrl: URL,
  firstSitemap: FetchResult
): Promise<URL[]> {
  const sitemapQueue: Array<{ url: URL; body?: string }> = [
    { url: startUrl, body: firstSitemap.body },
  ];
  const visitedSitemaps = new Set<string>();
  const pageUrls = new Map<string, URL>();

  while (sitemapQueue.length > 0 && visitedSitemaps.size < MAX_SITEMAPS && pageUrls.size < MAX_PAGES) {
    const current = sitemapQueue.shift();
    if (!current || visitedSitemaps.has(current.url.href)) continue;
    visitedSitemaps.add(current.url.href);

    const sitemap =
      current.body === undefined
        ? await fetchPublicUrl(current.url.href, startUrl)
        : { body: current.body };
    const locations = parseSitemap(sitemap.body);

    for (const rawPageUrl of locations.pages) {
      const pageUrl = sameOriginUrl(rawPageUrl, startUrl.origin);
      if (pageUrl) pageUrls.set(pageUrl.href, pageUrl);
    }

    for (const rawSitemapUrl of locations.sitemaps) {
      const sitemapUrl = sameOriginUrl(rawSitemapUrl, startUrl.origin);
      if (sitemapUrl && !visitedSitemaps.has(sitemapUrl.href)) {
        sitemapQueue.push({ url: sitemapUrl });
      }
    }
  }

  return [...pageUrls.values()].slice(0, MAX_PAGES);
}

export async function crawlWebsite(rawUrl: string): Promise<{
  text: string;
  pagesCrawled: number;
}> {
  const startUrl = await validateWebsiteUrl(rawUrl);
  const firstResponse = await fetchPublicUrl(startUrl.href, startUrl);
  const sitemapMode = isSitemapResponse(firstResponse);

  if (!sitemapMode && !isHtmlResponse(firstResponse)) {
    throw createRequestError('URL nguồn phải trả về HTML hoặc sitemap XML');
  }

  const pageQueue: URL[] = sitemapMode
    ? await collectSitemapPages(startUrl, firstResponse)
    : [startUrl];
  const pendingResponses = new Map<string, FetchResult>();
  if (!sitemapMode) pendingResponses.set(startUrl.href, firstResponse);

  const visited = new Set<string>();
  const sections: string[] = [];
  let totalCharacters = 0;

  while (pageQueue.length > 0 && visited.size < MAX_PAGES && totalCharacters < MAX_CRAWLED_CHARACTERS) {
    const pageUrl = pageQueue.shift();
    if (!pageUrl || visited.has(pageUrl.href)) continue;
    visited.add(pageUrl.href);

    const response =
      pendingResponses.get(pageUrl.href) ?? (await fetchPublicUrl(pageUrl.href, startUrl));
    if (!isHtmlResponse(response)) continue;

    const page = extractPageContent(response.body, response.url);
    if (page.text) {
      const remaining = MAX_CRAWLED_CHARACTERS - totalCharacters;
      const content = page.text.slice(0, remaining);
      sections.push(
        `URL: ${response.url.href}${page.title ? `\nTitle: ${page.title}` : ''}\n${content}`
      );
      totalCharacters += content.length;
    }

    for (const link of page.links) {
      if (!visited.has(link.href) && !pageQueue.some((queued) => queued.href === link.href)) {
        pageQueue.push(link);
      }
    }
  }

  if (sections.length === 0) {
    throw createRequestError('Không tìm thấy nội dung HTML có thể lập chỉ mục');
  }

  return { text: sections.join('\n\n---\n\n'), pagesCrawled: visited.size };
}
