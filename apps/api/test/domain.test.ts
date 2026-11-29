import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDomain } from '../src/modules/chatbots/chatbots.service.js';
import { DEFAULT_MODEL_ID, normalizeModelId } from '../src/modules/models/models.service.js';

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

test('normalizeModelId thay model Gemini đã ngừng hỗ trợ bằng model mặc định', () => {
  assert.equal(normalizeModelId('gemini-2.5-flash'), DEFAULT_MODEL_ID);
  assert.equal(normalizeModelId(null), DEFAULT_MODEL_ID);
});

test('normalizeModelId giữ nguyên model khác', () => {
  assert.equal(normalizeModelId('custom-model'), 'custom-model');
});
