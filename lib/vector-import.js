// ============================================================
// 外部切片与向量导入：解析 JSON / JSONL（纯函数，便于单元测试）
// ============================================================
//
// 支持的文件形态（向量需与当前 Embedding 模型同一维度、同一模型生成）：
//   1. { dims, model, items: [{ text, vector, stageIdx, chunkIdx }] }
//   2. [{ text, vector, stageIdx, chunkIdx }, ...]
//   3. JSONL：每行一个 { text, vector, stageIdx, chunkIdx }
//   4. { input: ["...", ...], data: [{ embedding, index }] }   —— OpenAI embeddings 接口原样返回
// 字段别名：text|content|chunk ；vector|embedding ；stageIdx|stage|stage_index ；chunkIdx|index|chunk_index

function niToNumberArray(value) {
    if (Array.isArray(value)) return value.map(Number);
    if (ArrayBuffer.isView(value)) return Array.from(value).map(Number);
    if (typeof value === 'string' && value.length > 0) {
        try {
            const bin = atob(value);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            if (bytes.byteLength % 4 !== 0) return null;
            return Array.from(new Float32Array(bytes.buffer));
        } catch (_) { return null; }
    }
    return null;
}

function niPick(obj, keys) {
    for (const key of keys) {
        if (obj[key] !== undefined && obj[key] !== null) return obj[key];
    }
    return undefined;
}

function niToInt(value) {
    const n = parseInt(value, 10);
    return Number.isFinite(n) ? n : undefined;
}

function niNormalizeExternalItem(raw, fallbackIdx, baseStage) {
    if (!raw || typeof raw !== 'object') return { error: `第 ${fallbackIdx + 1} 条不是对象` };
    const text = String(niPick(raw, ['text', 'content', 'chunk']) ?? '').trim();
    const vectorRaw = niPick(raw, ['vector', 'embedding']);
    const vector = niToNumberArray(vectorRaw);
    if (!text) return { error: `第 ${fallbackIdx + 1} 条缺少 text` };
    if (!vector || vector.length === 0) return { error: `第 ${fallbackIdx + 1} 条缺少 vector` };
    if (vector.some(n => !Number.isFinite(n))) return { error: `第 ${fallbackIdx + 1} 条的 vector 含非数字` };
    const stageIdx = niToInt(niPick(raw, ['stageIdx', 'stage', 'stage_index'])) ?? baseStage ?? 1;
    const chunkIdx = niToInt(niPick(raw, ['chunkIdx', 'index', 'chunk_index'])) ?? fallbackIdx;
    return {
        text,
        vector,
        stageIdx: Math.max(1, stageIdx),
        chunkIdx: Math.max(0, chunkIdx),
        sourceChunkIdx: niToInt(raw.sourceChunkIdx) ?? chunkIdx,
    };
}

export function niParseExternalVectorFile(text) {
    const raw = String(text || '').trim();
    if (!raw) return { items: [], dims: 0, model: '', errors: ['文件为空'] };
    let root;
    try {
        if (raw.startsWith('[') || raw.startsWith('{')) {
            try {
                root = JSON.parse(raw);
            } catch (_) {
                root = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => JSON.parse(l));
            }
        } else {
            root = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => JSON.parse(l));
        }
    } catch (e) {
        return { items: [], dims: 0, model: '', errors: [`JSON 解析失败：${e.message}`] };
    }

    let list;
    let baseStage;
    let dims = 0;
    let model = '';
    if (Array.isArray(root)) {
        list = root;
    } else if (root && typeof root === 'object') {
        list = root.items || root.chunks || root.vectors || root.segments || null;
        if (!Array.isArray(root.input) && Array.isArray(root.data) && !list) list = root.data;
        model = String(root.model || root.embedding_model || '').trim();
        dims = niToInt(root.dims ?? root.dimensions ?? root.dim) || 0;
        baseStage = niToInt(root.stageIdx ?? root.stage);
        if ((!Array.isArray(list) || list.length === 0) && Array.isArray(root.input) && Array.isArray(root.data)) {
            list = root.data.map(d => ({ text: root.input[d.index ?? 0], embedding: d.embedding }));
        }
    } else {
        list = [];
    }

    const items = [];
    const errors = [];
    (Array.isArray(list) ? list : []).forEach((rawItem, i) => {
        const r = niNormalizeExternalItem(rawItem, i, baseStage);
        if (r.error) errors.push(r.error); else items.push(r);
    });

    if (items.length) {
        const first = items[0].vector.length;
        dims = dims || first;
        items.forEach((item, i) => {
            if (item.vector.length !== dims) errors.push(`第 ${i + 1} 条向量维度 ${item.vector.length} 与 ${dims} 不一致`);
        });
    }
    const dup = new Set();
    items.forEach(item => {
        const k = `s${item.stageIdx}_c${item.chunkIdx}`;
        if (dup.has(k)) errors.push(`重复的阶段/块编号：${k}`);
        dup.add(k);
    });
    return { items, dims, model, errors };
}
