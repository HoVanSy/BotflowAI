import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkText, estimateTokens } from '../src/modules/knowledge/chunker.js';

test('estimateTokens trả 0 với chuỗi rỗng', () => {
  assert.equal(estimateTokens(''), 0);
  assert.equal(estimateTokens('   \n\t '), 0);
});

test('estimateTokens ước lượng ~4 ký tự / token và tối thiểu 1', () => {
  assert.equal(estimateTokens('abcd'), 1);
  assert.equal(estimateTokens('a'.repeat(400)), 100);
});

test('chunkText trả mảng rỗng với văn bản rỗng', () => {
  assert.deepEqual(chunkText(''), []);
  assert.deepEqual(chunkText('  \n\n  '), []);
});

test('chunkText giữ nguyên văn bản ngắn trong một chunk', () => {
  const chunks = chunkText('Xin chào, đây là tài liệu ngắn.');
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].chunkIndex, 0);
  assert.equal(chunks[0].content, 'Xin chào, đây là tài liệu ngắn.');
});

test('chunkText cắt văn bản dài thành nhiều chunk có chỉ số tăng dần', () => {
  const sentence = 'Đây là một câu kiểm thử cho bộ cắt văn bản. ';
  const raw = sentence.repeat(60);
  const chunks = chunkText(raw, { chunkSize: 200, overlap: 40 });

  assert.ok(chunks.length > 3, `phải tạo nhiều chunk, nhận được ${chunks.length}`);
  chunks.forEach((chunk, i) => {
    assert.equal(chunk.chunkIndex, i);
    assert.ok(chunk.content.length > 0);
    assert.ok(chunk.content.length <= 200, `chunk ${i} dài ${chunk.content.length} ký tự`);
  });
});

test('chunkText không làm mất nội dung gốc (mọi câu đều xuất hiện)', () => {
  const sentences = Array.from({ length: 40 }, (_, i) => `Câu số ${i} nói về chủ đề ${i}.`);
  const chunks = chunkText(sentences.join(' '), { chunkSize: 150, overlap: 30 });
  const joined = chunks.map((c) => c.content).join(' ');

  for (const sentence of sentences) {
    assert.ok(joined.includes(sentence), `thiếu nội dung: ${sentence}`);
  }
});

test('chunkText chuẩn hoá CRLF và gộp nhiều dòng trống liên tiếp', () => {
  const chunks = chunkText('Dòng một.\r\n\r\n\r\n\r\nDòng hai.');
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].content, 'Dòng một.\n\nDòng hai.');
});

test('chunkText giới hạn overlap để luôn tiến về phía trước (không lặp vô hạn)', () => {
  const raw = 'a'.repeat(1000);
  const chunks = chunkText(raw, { chunkSize: 100, overlap: 500 });
  assert.ok(chunks.length >= 10 && chunks.length <= 1000, `số chunk bất thường: ${chunks.length}`);
});
