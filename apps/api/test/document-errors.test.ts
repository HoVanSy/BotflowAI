import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDocumentProcessingError } from '../src/modules/knowledge/document-errors.js';

test('formats crawler 403 errors into an actionable message', () => {
  assert.match(
    formatDocumentProcessingError(new Error('Website trả về HTTP 403')),
    /chặn truy cập tự động/
  );
});

test('formats Gemini quota and temporary service errors', () => {
  assert.match(
    formatDocumentProcessingError(new Error('Gemini embedding error (429): quota')),
    /hết hạn mức embedding/
  );
  assert.match(
    formatDocumentProcessingError(new Error('Gemini embedding error (503): unavailable')),
    /tạm thời không khả dụng/
  );
});
