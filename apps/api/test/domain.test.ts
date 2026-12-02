import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import chatRoutes from '../src/modules/chat/chat.routes.js';
import { normalizeDomain } from '../src/modules/chatbots/chatbots.service.js';
import { exceedsWorkspaceTokenQuota } from '../src/modules/analytics/analytics.service.js';
import { DEFAULT_MODEL_ID, normalizeModelId } from '../src/modules/models/models.service.js';
import {
  extractWidgetHostname,
  isWidgetDomainAllowed,
} from '../src/modules/chat/widget-security.js';

test('normalizeDomain lấy hostname từ URL đầy đủ', () => {
  assert.equal(normalizeDomain('https://example.com/path?x=1'), 'example.com');
});

test('normalizeDomain thêm protocol khi thiếu', () => {
  assert.equal(normalizeDomain('example.com'), 'example.com');
  assert.equal(normalizeDomain('shop.example.com/checkout'), 'shop.example.com');
});

test('normalizeDomain bỏ cổng, khoảng trắng và chữ hoa', () => {
  assert.equal(normalizeDomain('  EXAMPLE.com:8080  '), 'example.com');
});

test('normalizeDomain bỏ dấu chấm ở đầu/cuối', () => {
  assert.equal(normalizeDomain('.example.com.'), 'example.com');
});

test('normalizeDomain trả chuỗi rỗng với input rỗng', () => {
  assert.equal(normalizeDomain(''), '');
  assert.equal(normalizeDomain('   '), '');
});

test('normalizeDomain giữ nguyên localhost để test nội bộ', () => {
  assert.equal(normalizeDomain('http://localhost:5174'), 'localhost');
});

test('widget yêu cầu origin nằm trong allowlist ở production', () => {
  assert.equal(extractWidgetHostname('https://shop.example.com/page'), 'shop.example.com');
  assert.equal(isWidgetDomainAllowed('shop.example.com', ['example.com'], true), true);
  assert.equal(isWidgetDomainAllowed('evil-example.com', ['example.com'], true), false);
  assert.equal(isWidgetDomainAllowed(null, ['example.com'], true), false);
  assert.equal(isWidgetDomainAllowed('shop.example.com', [], true), false);
});

test('widget giữ localhost và domain chưa khai báo trong môi trường phát triển', () => {
  assert.equal(isWidgetDomainAllowed(null, [], false), true);
  assert.equal(isWidgetDomainAllowed('localhost', ['example.com'], false), true);
});

test('widget giới hạn tổng cộng 15 tin nhắn mỗi phút trên các endpoint gửi tin', async () => {
  const app = Fastify();
  app.decorate('authenticate', async () => {});
  app.decorate('requireWorkspaceRole', async () => ({ role: 'owner' }));
  await app.register(rateLimit, { global: false });
  await app.register(chatRoutes, { prefix: '/api/v1/chat' });

  try {
    for (let i = 0; i < 15; i += 1) {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/chat/stream',
        payload: {},
      });
      assert.equal(response.statusCode, 400);
    }

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/chat/visitor-message',
      payload: {},
    });
    assert.equal(response.statusCode, 429);
  } finally {
    await app.close();
  }
});

test('normalizeModelId thay model Gemini đã ngừng hỗ trợ bằng model mặc định', () => {
  assert.equal(normalizeModelId('gemini-2.5-flash'), DEFAULT_MODEL_ID);
  assert.equal(normalizeModelId(null), DEFAULT_MODEL_ID);
});

test('normalizeModelId giữ nguyên model khác', () => {
  assert.equal(normalizeModelId('custom-model'), 'custom-model');
});

test('hạn mức token cho phép mức dùng đúng bằng quota nhưng chặn vượt quota', () => {
  assert.equal(exceedsWorkspaceTokenQuota(90, 100, 10), false);
  assert.equal(exceedsWorkspaceTokenQuota(90, 100, 11), true);
  assert.equal(exceedsWorkspaceTokenQuota(100, 100, 0), true);
});
