import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractPageContent,
  isPublicIpAddress,
  parseSitemap,
} from '../src/modules/knowledge/website-crawler.js';

test('crawler accepts public IPs and rejects private or loopback IPs', () => {
  assert.equal(isPublicIpAddress('8.8.8.8'), true);
  assert.equal(isPublicIpAddress('2606:4700:4700::1111'), true);
  assert.equal(isPublicIpAddress('10.0.0.1'), false);
  assert.equal(isPublicIpAddress('127.0.0.1'), false);
  assert.equal(isPublicIpAddress('::1'), false);
});

test('extractPageContent removes non-content elements and only keeps same-origin links', () => {
  const page = extractPageContent(
    '<html><head><title>  Help   Center </title></head><body><nav>Nav</nav>' +
      '<main><p>Useful content</p> <a href="/guide">Guide</a> ' +
      '<a href="https://other.example/secret">External</a></main>' +
      '<footer>Footer</footer><script>hidden()</script></body></html>',
    new URL('https://example.com/help')
  );

  assert.equal(page.title, 'Help Center');
  assert.equal(page.text, 'Useful content Guide External');
  assert.deepEqual(page.links.map((link) => link.href), ['https://example.com/guide']);
});

test('parseSitemap reads page URLs and nested sitemap URLs', () => {
  const pages = parseSitemap(
    '<urlset><url><loc>https://example.com/one</loc></url>' +
      '<url><loc>https://example.com/two</loc></url></urlset>'
  );
  assert.deepEqual(pages, {
    pages: ['https://example.com/one', 'https://example.com/two'],
    sitemaps: [],
  });

  const nested = parseSitemap(
    '<sitemapindex><sitemap><loc>https://example.com/nested.xml</loc></sitemap></sitemapindex>'
  );
  assert.deepEqual(nested, {
    pages: [],
    sitemaps: ['https://example.com/nested.xml'],
  });
});
