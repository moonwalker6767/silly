// node ni-transbook.test.mjs — 穿书模式：AI 判定归档的楼层依据（v1.1.26）
import assert from 'node:assert/strict';
import {
    niNormalizeTbEvidenceText,
    niNormalizeTbNodeDoneEvidence,
    niValidateTbArchiveEvidence,
} from './lib/transbook-system.js';

// ── 归一化：忽略空白与标点 ──
assert.equal(niNormalizeTbEvidenceText(' 你好，世界！\n— OK. '), '你好世界ok');
assert.equal(niNormalizeTbEvidenceText(null), '');

// ── 从存档恢复：只保留结构完整的条目 ──
{
    const out = niNormalizeTbNodeDoneEvidence({
        a: { floors: [3, '4', 4, -1, 'x'], snippets: [' 甲', '', '乙'], at: '12' },
        b: { floors: [], snippets: [] },
        c: 'junk',
    });
    assert.deepEqual(Object.keys(out), ['a']);
    assert.deepEqual(out.a.floors, [3, 4]);
    assert.deepEqual(out.a.snippets, ['甲', '乙']);
    assert.equal(out.a.at, 12);
    assert.deepEqual(niNormalizeTbNodeDoneEvidence(null), {});
}

// ── 校验：依据片段仍在 → 更新楼层；不在 → 失效 ──
{
    const chat = [
        { mes: '第一楼。' },
        { mes: '她终于把玉佩交给了他。' },
        { mes: '远处传来钟声。' },
    ];
    const norm = list => list.map(m => niNormalizeTbEvidenceText(m.mes));
    const evidence = {
        n1: { floors: [1], snippets: ['她终于把玉佩交给了他'], at: 1 },
        n2: { floors: [2], snippets: ['这句话从未出现过'], at: 2 },
    };
    let result = niValidateTbArchiveEvidence(evidence, norm(chat));
    assert.deepEqual(result.invalidIds, ['n2'], '依据不在任何楼层 → 失效');
    assert.deepEqual(result.floorsById.n1, [1]);

    // 删除第 0 楼后，原第 1 楼前移为第 0 楼：依据仍能找到，楼层记录跟着更新
    chat.shift();
    result = niValidateTbArchiveEvidence(evidence, norm(chat));
    assert.deepEqual(result.invalidIds, ['n2']);
    assert.deepEqual(result.floorsById.n1, [0], '楼层编号随删除前移');

    // 重新生成改写了该楼层：依据消失 → 失效
    chat[0].mes = '她转身离开，什么也没有留下。';
    result = niValidateTbArchiveEvidence(evidence, norm(chat));
    assert.deepEqual(result.invalidIds.sort(), ['n1', 'n2']);

    // 过短的片段不参与匹配，避免「的」「了」误命中
    const short = niValidateTbArchiveEvidence({ n3: { floors: [], snippets: ['他'], at: 0 } }, norm(chat));
    assert.deepEqual(short.invalidIds, ['n3']);
    assert.deepEqual(niValidateTbArchiveEvidence({}, []).invalidIds, []);
}

console.log('ni-transbook tests passed');
