// node ni-vector.test.mjs — v1.1.23 向量召回纯函数 + 选块管线单测
import assert from 'node:assert/strict';
import {
    niResolveAdaptiveRecallThreshold,
    niResolveHistoryRecallThreshold,
    niMaxWeightedQuerySim,
    niBuildRecallChunkLabel,
    niIsRecallChunkExcluded,
    niFilterRecallExcluded,
    niNodeAwareRecallScore,
    niSelectNodeAwareRecallCandidates,
    cosineSim,
    isVectorRowCompatible,
    createVectorRecallService,
} from './lib/vector-system.js';

const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

// ── 自适应阈值：只放宽、不收紧，有下限 ──
{
    assert.equal(niResolveAdaptiveRecallThreshold(0.5, 0.62), 0.5, '最高分高于阈值时维持用户阈值');
    assert.ok(Math.abs(niResolveAdaptiveRecallThreshold(0.5, 0.3) - 0.22) < 1e-9, '整池偏低时压到 最高分-0.08');
    assert.equal(niResolveAdaptiveRecallThreshold(0.5, 0.05), 0.2, '不低于 floor');
    assert.equal(niResolveAdaptiveRecallThreshold(0.5, 0.05, { floor: 0.12 }), 0.12, '前情池 floor 可单独指定');
    assert.equal(niResolveAdaptiveRecallThreshold(0, 0.9), 0, '阈值为 0 视为不过滤');
    assert.equal(niResolveAdaptiveRecallThreshold(0.5, NaN), 0.5, '没有候选分数时维持原阈值');
    assert.ok(Math.abs(niResolveHistoryRecallThreshold(0.5) - 0.3) < 1e-9);
}

// ── 多条查询逐条打分取加权 max，不做平均 ──
{
    const q = [[1, 0], [0, 1]];
    const w = [1, 0.5];
    assert.equal(niMaxWeightedQuerySim(q, w, [1, 0], dot), 1.0, '主引子满权重');
    assert.ok(Math.abs(niMaxWeightedQuerySim(q, w, [0, 1], dot) - 0.8) < 1e-9, '次引子按 0.6+0.4*0.5 缩放');
    assert.equal(niMaxWeightedQuerySim([[3, 4]], [1], [3, 4], (a, b) => cosineSim(a, b)), 1, '单条查询等价旧余弦');
    assert.equal(niMaxWeightedQuerySim([], [], [1, 0], dot), 0);
    assert.equal(niMaxWeightedQuerySim(q, w, [1, 0], null), 0);
}

// ── 不再召回：源段号优先，原文指纹兜底，src:null 不误伤源段#1 ──
{
    assert.equal(niIsRecallChunkExcluded({ sourceChunkIdx: 3, text: 'a  b' }, [{ src: 3 }]), true);
    assert.equal(niIsRecallChunkExcluded({ sourceChunkIdx: 4, text: 'a  b' }, [{ src: null, textKey: 'a b' }]), true, 'textKey 折叠空白后匹配');
    assert.equal(niIsRecallChunkExcluded({ sourceChunkIdx: 0, text: 'zzz' }, [{ src: null, textKey: 'a b' }]), false, 'src:null 不能被当成 0');
    assert.equal(niIsRecallChunkExcluded({ sourceChunkIdx: 4, text: 'a  b' }, [{ src: 3 }]), false);
    assert.equal(niIsRecallChunkExcluded({ sourceChunkIdx: 4, text: 'a  b' }, []), false);
    const kept = niFilterRecallExcluded(
        [{ sourceChunkIdx: 1, text: 'x' }, { sourceChunkIdx: 2, text: 'y' }],
        [{ src: 2 }],
    );
    assert.deepEqual(kept.map(c => c.sourceChunkIdx), [1]);
}

// ── 节点邻近加权：越近越高，且随距离衰减 ──
{
    const mk = (src) => ({ score: 0.4, semanticScore: 0.4, sourceChunkIdx: src, text: 't' });
    const ctx = { anchorChunkIdx: 10 };
    const near = niNodeAwareRecallScore(mk(10), ctx);
    const mid = niNodeAwareRecallScore(mk(12), ctx);
    const far = niNodeAwareRecallScore(mk(40), ctx);
    assert.ok(near > mid && mid > far, 'near > mid > far');
    assert.ok(Math.abs(near - 0.65) < 1e-9, '距离 0：+0.25 邻近加成');
    assert.ok(far < 0.4, '远距离旧剧情净降权');
    assert.equal(niNodeAwareRecallScore(mk(10), null), 0.4, '没有锚点时保持原分');
    assert.equal(niNodeAwareRecallScore({ score: 0.4 }, ctx), 0.4, '没有源段号时保持原分');

    // 相对线：只保留与最高分差距在 relativeWindow 内的块（默认 0.12），远处旧剧情即使过线也被裁掉
    const picked = niSelectNodeAwareRecallCandidates([mk(40), mk(10), mk(11)], 3, ctx, { minScore: 0, relativeWindow: 0.2 });
    assert.deepEqual(picked.map(c => c.sourceChunkIdx), [10, 11], '邻近的块优先占名额');
    assert.equal(picked[0].semanticScore, 0.4, 'semanticScore 不被覆盖，供分数分解使用');
    assert.deepEqual(
        niSelectNodeAwareRecallCandidates([mk(40), mk(10), mk(11)], 3, ctx, { minScore: 0 }).map(c => c.sourceChunkIdx),
        [10],
        '默认相对线下，分数落后超过 0.12 的块被裁掉',
    );
}

// ── 召回条目标签 ──
{
    assert.equal(niBuildRecallChunkLabel({ stageIdx: 2, sourceChunkIdx: 4 }), '阶段2 · 源段#5');
    assert.equal(niBuildRecallChunkLabel({ stageIdx: 2, chunkIdx: 0 }), '阶段2 · 块#1');
    assert.equal(niBuildRecallChunkLabel({}), '原著片段');
}

// ── 选块管线（createVectorRecallService 接线）：加权 max / 排除列表 / debug 分数分解 ──
{
    const rows = [
        { stageIdx: 1, chunkIdx: 0, sourceChunkIdx: 0, text: '甲段', vector: [1, 0] },
        { stageIdx: 1, chunkIdx: 1, sourceChunkIdx: 1, text: '乙段', vector: [0, 1] },
        { stageIdx: 1, chunkIdx: 2, sourceChunkIdx: 2, text: '丙段', vector: [0.6, 0.8] },
    ];
    let excluded = [];
    const mkService = () => createVectorRecallService({
        getSettings: () => ({ recallTopK: 2, recallThresh: 0.5, vecModel: '' }),
        getState: () => ({ novelKey: 'k', stageStates: { 1: true }, stageVecDone: { 1: true } }),
        defaultSettings: { recallTopK: 3, recallThresh: 0.5 },
        dbLoadByNovel: async () => rows,
        cosineSim,
        isVectorRowCompatible,
        embeddingClient: {
            // 查询引子直接用固定向量，避免依赖模型
            niRequestEmbeddings: async (inputs) => inputs.map(text => (text.includes('场景') ? [1, 0] : [0, 1])),
            embedText: async () => [1, 0],
        },
        getExcludedRecalls: () => excluded,
    });

    const svc = mkService();
    const debug = {};
    const text = await svc.recallRelevantWeighted(
        [{ text: '当前场景', weight: 1 }, { text: '剧情目标', weight: 0.5 }],
        [1],
        { splitSections: true, recallDebug: debug },
    );
    // 乙段与平均向量 ([0.67,0.33]) 的余弦只有 ~0.45，旧逻辑会丢掉；逐条取 max 后为 0.8，应被召回
    assert.ok(text.includes('乙段'), '次引子的高分不应被平均稀释');
    assert.ok(text.includes('甲段'));
    assert.ok(!text.includes('丙段'), 'topK=2 时分数最低的丙段落选');
    assert.deepEqual(debug.queryTexts.map(q => q.weight), [1, 0.5]);
    assert.equal(debug.queryTexts[1].text, '剧情目标');
    assert.equal(debug.effThresh, 0.5, '最高分正常时维持用户阈值');
    assert.equal(debug.excludedHits, 0);
    assert.deepEqual(debug.selected.map(s => s.label), ['阶段1 · 源段#1', '阶段1 · 源段#2']);
    assert.equal(debug.selected[1].semanticScore, 0.8);
    assert.equal(debug.selected[1].nodeBonus, null, '无节点上下文时邻近分为空');
    assert.equal(debug.selected[0].pool, 'current');

    // 排除乙段：下一轮只召回甲段（+丙段补位），并记录命中数
    excluded = [{ src: 1, textKey: '乙段', title: '阶段1 · 源段#2', preview: '乙段', at: 0 }];
    const debug2 = {};
    const text2 = await svc.recallRelevantWeighted(
        [{ text: '当前场景', weight: 1 }, { text: '剧情目标', weight: 0.5 }],
        [1],
        { splitSections: true, recallDebug: debug2 },
    );
    assert.ok(!text2.includes('乙段'), '排除列表中的源段不再召回');
    assert.equal(debug2.excludedHits, 1);
    assert.ok(debug2.selected.every(s => s.sourceChunkIdx !== 1));

    // 单查询路径：queryVectors=[v], weights=[1]，等价旧余弦打分
    const debug3 = {};
    const text3 = await svc.recallRelevant('当前场景', [1], { splitSections: true, recallDebug: debug3 });
    assert.ok(text3.includes('甲段'));
    assert.deepEqual(debug3.queryTexts, [{ text: '当前场景', weight: 1 }]);
    assert.equal(debug3.selected[0].semanticScore, 1);
}

console.log('ni-vector tests passed');
