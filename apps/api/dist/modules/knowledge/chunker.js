export function estimateTokens(text) {
    const cleaned = text.trim();
    if (!cleaned)
        return 0;
    return Math.max(1, Math.ceil(cleaned.length / 4));
}
export function chunkText(rawText, options = {}) {
    const chunkSize = options.chunkSize ?? 800;
    const overlap = Math.min(options.overlap ?? 120, Math.floor(chunkSize / 2));
    const normalized = rawText.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!normalized)
        return [];
    const chunks = [];
    let start = 0;
    let index = 0;
    while (start < normalized.length) {
        let end = Math.min(start + chunkSize, normalized.length);
        if (end < normalized.length) {
            const windowSlice = normalized.slice(start, end);
            const breakCandidates = [
                windowSlice.lastIndexOf('\n\n'),
                windowSlice.lastIndexOf('\n'),
                windowSlice.lastIndexOf('. '),
                windowSlice.lastIndexOf('! '),
                windowSlice.lastIndexOf('? '),
                windowSlice.lastIndexOf(' '),
            ];
            const bestBreak = Math.max(...breakCandidates);
            if (bestBreak > Math.floor(chunkSize * 0.4)) {
                end = start + bestBreak + 1;
            }
        }
        const slice = normalized.slice(start, end).trim();
        if (slice.length > 0) {
            chunks.push({
                chunkIndex: index++,
                content: slice,
                tokenCount: estimateTokens(slice),
            });
        }
        if (end >= normalized.length)
            break;
        start = Math.max(end - overlap, start + 1);
    }
    return chunks;
}
