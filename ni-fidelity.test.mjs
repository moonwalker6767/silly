// node lib-tests/ni-fidelity.test.mjs — 原著还原引擎纯函数单测
import assert from 'node:assert/strict';
import {
    niExtractForeshadows,
    niBuildForeshadowInjectionText,
    niBuildSpacetimeAnchorText,
    niBuildGlobalRelationGraphText,
    niBuildPrequelInjectionText,
    niNormalizePrequelPack,
    niDistillPrequelPackFromState,
    niBuildPrequelDraftPrompt,
    niExtractPivotProseSlice,
    niExtractCharacterVoiceLines,
} from './lib/novel-fidelity.js';

// ── 测试数据：两阶段、带【伏笔】与 pivot 节点 ──
const mkState = () => ({
    stageMapN: 2,
    plots: {
        main: [
            { type: 'main', title: '初入宗门', body: '林晚初入青云宗，与沈青不打不相识。沈青说道：“这地方可不是你能撒野的。”',
              stageIdx: 1, _chunkIdx: 0, branch_links: ['【伏笔】玉佩'], time: '三月朔日', location: '青云宗山门' },
            { type: 'main', title: '玉佩之谜', body: '玉佩在宗门大比上发光，师父的死亡真相终于揭晓。林晚笑道：“原来你一直都在骗我。”',
              stageIdx: 2, _chunkIdx: 1, branch_links: [] },
        ],
        sub: [
            { type: 'sub', title: '沈青同门', body: '沈青是林晚的同门师兄，两人亦敌亦友。', stageIdx: 1, _chunkIdx: 0, branch_links: [] },
        ],
        pivot: [
            { type: 'pivot', title: '大比对峙', body: '大比台上林晚与沈青对决，牵出玉佩真相。', stageIdx: 2, _chunkIdx: 1, starred: true },
        ],
    },
    chunkResults: [
        '林晚初入青云宗，沈青说道：“这地方可不是你能撒野的。”师父赠玉佩，语焉不详。',
        '大比爆发，玉佩发光，真相揭晓，师父之死另有隐情。',
    ],
    chunkStageMap: { 0: [1], 1: [2] },
    characters: [
        { name: '林晚', role: '主角', identity: '青云宗弟子', relations: '沈青：同门师姐，亦敌亦友', aliases: [] },
        { name: '沈青', role: '配角', identity: '沈师姐', relations: '林晚：师弟', aliases: [{ text: '沈师姐' }] },
    ],
});

let pass = 0, fail = 0;
const t = (name, fn) => {
    try { fn(); pass++; console.log(`  ok  ${name}`); }
    catch (e) { fail++; console.error(`FAIL  ${name}\n      ${e.message}`); }
};

t('niExtractForeshadows 找到玉佩伏笔', () => {
    const items = niExtractForeshadows(mkState(), 0);
    assert.ok(items.some(i => i.name === '玉佩'), JSON.stringify(items));
    const it = items.find(i => i.name === '玉佩');
    assert.equal(it.plantedStage, 1);
});

t('cur=2 时玉佩伏笔判为 resolved', () => {
    const it = niExtractForeshadows(mkState(), 2).find(i => i.name === '玉佩');
    assert.equal(it.status, 'resolved');
});

t('cur=1 时玉佩伏笔为 active/approaching', () => {
    const it = niExtractForeshadows(mkState(), 1).find(i => i.name === '玉佩');
    assert.ok(['active', 'approaching'].includes(it.status), it.status);
});

t('注入文本带伏笔账本包裹', () => {
    const txt = niBuildForeshadowInjectionText(mkState(), 1, { maxItems: 4 });
    assert.match(txt, /未回收伏笔账本/);
    assert.match(txt, /玉佩/);
});

t('时空锚点取 pivot/time/location', () => {
    const cur = { type: 'main', title: '初入宗门', time: '三月朔日', location: '青云宗山门' };
    const txt = niBuildSpacetimeAnchorText(mkState(), 1, cur);
    assert.match(txt, /当前时空坐标/);
    assert.match(txt, /三月朔日/);
    assert.match(txt, /青云宗山门/);
});

t('关系网防初见 + 自由文本解析', () => {
    const txt = niBuildGlobalRelationGraphText(mkState(), 1, { maxEdges: 18, prequelPack: null, customText: '林晚 ↔ 师父：授业恩师' });
    assert.match(txt, /核心人物关系网/);
    assert.match(txt, /林晚 ↔ 沈青/);
    assert.match(txt, /林晚 ↔ 师父/);
});

t('前作遗产包 normalize/注入', () => {
    const pack = niNormalizePrequelPack(JSON.stringify({
        title: '前传', summary: '前作主线。', deadOrExited: ['老宗主（死亡）'],
        relations: ['林晚 ↔ 师父：授业'], openForeshadows: ['神秘玉佩'],
    }));
    assert.equal(pack.title, '前传');
    const txt = niBuildPrequelInjectionText(pack);
    assert.match(txt, /前作遗产账本/);
    assert.match(txt, /《前传》/);
    assert.match(txt, /神秘玉佩/);
});

t('蒸馏导出产出可 normalize 的账本', () => {
    const pack = niDistillPrequelPackFromState(mkState(), '测试书');
    assert.ok(pack && typeof pack === 'object');
    const again = niNormalizePrequelPack(JSON.stringify(pack));
    assert.ok(again);
});

t('AI 起草提示词包含 JSON 约束', () => {
    const p = niBuildPrequelDraftPrompt('书名', '大纲');
    assert.match(p, /JSON/);
    assert.match(p, /书名/);
});

t('名场面原文节选（pivot/星标）', () => {
    const state = mkState();
    state.chunks = ['林晚初入青云宗。沈青拦住她。两人交手三十招不分胜负。', '大比台上。玉佩发光。真相揭晓。师父的死另有隐情。'];
    const txt = niExtractPivotProseSlice(state, state.plots.pivot[0], { maxChars: 120 });
    assert.match(txt, /原著此幕原文节选/);
});

t('原声台词抽取（名字+引号）', () => {
    const lines = niExtractCharacterVoiceLines(mkState(), mkState().characters[0], { maxLines: 3, maxTotalChars: 130 });
    assert.ok(Array.isArray(lines));
    assert.ok(lines.some(l => l.includes('撒野') || l.includes('骗我')), JSON.stringify(lines));
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
