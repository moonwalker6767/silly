// 来源体检：比较「本插件生成的角色 / 世界设定」与已有角色卡、世界书条目的重叠。
// 这里只做确定性的文本比对（不调用 AI，也不改任何设置），结果交给界面逐项处理。
// 目的：用户已经有角色卡和世界书时，能看出哪几条是重复的、哪几条说法不一致。

const NI_AUDIT_STOP_BIGRAMS = new Set([
    '什么', '以及', '没有', '他们', '我们', '你们', '这个', '那个', '一个', '可以', '已经',
    '因为', '所以', '但是', '如果', '就是', '不是', '的人', '自己', '这里', '那里', '时候',
    '其中', '对于', '关于', '通过', '进行', '成为', '或者', '还是', '然后', '而且', '不过',
]);

function niAuditNormalize(text) {
    return String(text ?? '').toLowerCase().replace(/[\s\u3000]+/g, '').replace(/[，。！？、；：“”‘’（）《》〈〉【】\[\]{}"'`~!@#$%^&*()_+\-=\\|\/.,:;<>?·…—]/g, '');
}

function niAuditBigrams(text) {
    const s = niAuditNormalize(text);
    const set = new Set();
    for (let i = 0; i < s.length - 1; i++) {
        const g = s.slice(i, i + 2);
        if (!NI_AUDIT_STOP_BIGRAMS.has(g)) set.add(g);
    }
    return set;
}

// Dice 系数，0~1；只看二元片段（中文按两个字切）的重合程度。
function niAuditSimilarity(a, b) {
    const A = niAuditBigrams(a);
    const B = niAuditBigrams(b);
    if (!A.size || !B.size) return 0;
    let shared = 0;
    for (const g of A) if (B.has(g)) shared++;
    return (2 * shared) / (A.size + B.size);
}

function niAuditSnippet(text, max = 180) {
    const s = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (s.length <= max) return s;
    return s.slice(0, max - 1) + '…';
}

function niAuditCharacterText(c) {
    if (!c) return '';
    const lines = [];
    if (c.identity) lines.push('身份：' + c.identity);
    if (c.appearance) lines.push('外貌：' + c.appearance);
    if (c.personality) lines.push('性格：' + c.personality);
    if (c.relations) lines.push('关系：' + c.relations);
    return lines.join('\n').trim();
}

function niAuditCardText(card) {
    if (!card) return '';
    const parts = [];
    if (card.description) parts.push(String(card.description));
    if (card.personality) parts.push(String(card.personality));
    if (card.scenario) parts.push(String(card.scenario));
    if (card.mes_example) parts.push(String(card.mes_example));
    return parts.join('\n').trim();
}

/**
 * 构建来源体检模型（纯函数，不改任何东西）。
 * @param {object} input
 * @param {Array} input.characters      插件角色 S.characters
 * @param {Array} input.categories      世界设定分类 [{id,label,enabled,content}]
 * @param {Array} input.loreEntries     世界书条目 [{uid,book,title,content,disabled}]
 * @param {object|null} input.card      当前角色卡字段（name/description/personality/scenario/mes_example）
 * @param {Array<string>} input.muted   用户已选择「以插件为准」的条目 uid（不再提示）
 * @returns {{rows:Array, counts:{duplicate:number, conflict:number, checked:number}}}
 */
export function niBuildSourceAudit({ characters = [], categories = [], loreEntries = [], card = null, muted = [] } = {}) {
    const ignored = new Set((Array.isArray(muted) ? muted : []).map(String));
    const sources = [];
    for (const e of (Array.isArray(loreEntries) ? loreEntries : [])) {
        if (!e || e.disabled) continue;
        const content = String(e.content ?? '').trim();
        if (!content) continue;
        sources.push({
            uid: String(e.uid ?? ('lore:' + sources.length)),
            book: String(e.book ?? '世界书'),
            title: String(e.title ?? '未命名条目'),
            content,
        });
    }
    const cardText = niAuditCardText(card);
    if (cardText) {
        sources.push({
            uid: 'card:0',
            book: '角色卡',
            title: String(card?.name ?? '当前角色卡'),
            content: cardText,
        });
    }

    const rows = [];
    const pushRow = (base, matches) => {
        const kept = matches.filter(m => !ignored.has(m.uid));
        rows.push({ ...base, matches: kept });
    };

    (Array.isArray(characters) ? characters : []).forEach((c, i) => {
        if (!c) return;
        const name = String(c.name ?? '').trim();
        if (!name) return;
        const text = niAuditCharacterText(c);
        if (!text) return;
        const normName = niAuditNormalize(name);
        const matches = [];
        if (normName.length >= 2) {
            for (const s of sources) {
                const inTitle = niAuditNormalize(s.title).includes(normName);
                const inBody = niAuditNormalize(s.content).includes(normName);
                if (!inTitle && !inBody) continue;
                const sim = niAuditSimilarity(text, s.content);
                matches.push({
                    uid: s.uid, book: s.book, title: s.title, where: inTitle ? '标题' : '正文',
                    similarity: Math.round(sim * 100) / 100,
                    tier: sim >= 0.45 ? 'duplicate' : 'conflict',
                    snippet: niAuditSnippet(s.content),
                    content: s.content,
                });
            }
        }
        matches.sort((a, b) => b.similarity - a.similarity);
        pushRow({ key: 'character:' + i, kind: 'character', index: i, name, enabled: c.enabled !== false, text }, matches.slice(0, 5));
    });

    (Array.isArray(categories) ? categories : []).forEach((c, i) => {
        if (!c) return;
        const text = String(c.content ?? '').trim();
        if (!text) return;
        const label = String(c.label ?? c.id ?? ('分类 ' + (i + 1))).trim();
        const matches = [];
        for (const s of sources) {
            const sim = niAuditSimilarity(text, s.content);
            if (sim < 0.3) continue;
            matches.push({
                uid: s.uid, book: s.book, title: s.title, where: '全文',
                similarity: Math.round(sim * 100) / 100,
                tier: sim >= 0.5 ? 'duplicate' : 'conflict',
                snippet: niAuditSnippet(s.content),
                content: s.content,
            });
        }
        matches.sort((a, b) => b.similarity - a.similarity);
        pushRow({ key: 'world:' + (c.id ?? i), kind: 'world', index: i, name: label, enabled: c.enabled !== false, text }, matches.slice(0, 3));
    });

    const counts = { duplicate: 0, conflict: 0, checked: 0 };
    for (const r of rows) {
        for (const m of r.matches) {
            if (m.tier === 'duplicate') counts.duplicate++;
            else counts.conflict++;
        }
        if (r.matches.length) counts.checked++;
    }
    return { rows, counts };
}

export { niAuditSnippet, niAuditSimilarity, niAuditNormalize };
