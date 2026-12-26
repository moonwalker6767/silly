/**
 * 角色「原著设定」：退场阶段、按阶段变化的关系、知情边界、出场索引。
 *
 * 这一层只做纯计算，不碰 DOM、不碰 state、不发请求，
 * 好处是「按第几阶段算」这种最容易写错的东西可以直接单测。
 */

/** 退场方式（只用于展示，不影响判断） */
export const NI_CHAR_EXIT_MODES = ['死亡', '离场', '失踪'];

/**
 * 规范化退场阶段：只接受 >=1 的整数，其余（含 ''、null、0、负数、NaN）一律 None。
 * @returns {number|null}
 */
export function niNormalizeExitStage(value) {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n) || n < 1) return null;
    return n;
}

/** 规范化退场方式 */
export function niNormalizeExitMode(value) {
    const s = String(value ?? '').trim();
    return NI_CHAR_EXIT_MODES.includes(s) ? s : '';
}

/**
 * 取出一个角色的「原著设定」摘要。
 * @param {{ exitStage?: any, exitMode?: any }} char
 * @returns {{ exitStage: number|null, exitMode: string, hasExit: boolean }}
 */
export function niResolveCharCanon(char = {}) {
    const exitStage = niNormalizeExitStage(char?.exitStage);
    const exitMode = niNormalizeExitMode(char?.exitMode);
    return { exitStage, exitMode, hasExit: exitStage != null };
}

/**
 * 到了退场阶段就算「已退场」。
 * stageIdx 不可用时（NaN/未传）一律当作「还没退场」，宁可按活着处理。
 * @param {object} char
 * @param {number} stageIdx 当前阶段（1 起）
 */
export function niIsCharExited(char, stageIdx) {
    const { exitStage } = niResolveCharCanon(char);
    if (exitStage == null) return false;
    const now = parseInt(stageIdx, 10);
    if (!Number.isFinite(now) || now < 1) return false;
    return now >= exitStage;
}

/** 「第 7 阶段·死亡」，没有退场就返回空串 */
export function niFormatCharExitLabel(char = {}) {
    const { exitStage, exitMode } = niResolveCharCanon(char);
    if (exitStage == null) return '';
    return `第 ${exitStage} 阶段${exitMode ? `·${exitMode}` : ''}`;
}

/* ------------------------------------------------------------------ */
/* 关系（按阶段）                                                       */
/* ------------------------------------------------------------------ */

/**
 * 规范化结构化关系行。
 * @param {Array<{target?: any, type?: any, fromStage?: any, toStage?: any}>} rows
 * @returns {Array<{target: string, type: string, fromStage: number|null, toStage: number|null}>}
 */
export function niNormalizeRelationRows(rows) {
    if (!Array.isArray(rows)) return [];
    const out = [];
    for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        const target = String(row.target ?? '').trim();
        const type = String(row.type ?? '').trim();
        if (!target && !type) continue;
        const fromStage = niNormalizeExitStage(row.fromStage);
        const toRaw = parseInt(row.toStage, 10);
        const toStage = Number.isFinite(toRaw) && toRaw >= 1 ? toRaw : null;
        out.push({ target, type, fromStage, toStage });
    }
    return out;
}

/**
 * 只保留「当前阶段仍然成立」的关系。
 * 没写阶段的行视为全程成立；fromStage > toStage 视为写反了，自动交换。
 */
export function niFilterRelationsByStage(rows, stageIdx) {
    const list = niNormalizeRelationRows(rows);
    const now = parseInt(stageIdx, 10);
    if (!Number.isFinite(now) || now < 1) return list.slice();
    return list.filter(row => {
        let from = row.fromStage;
        let to = row.toStage;
        if (from != null && to != null && from > to) { const t = from; from = to; to = t; }
        if (from != null && now < from) return false;
        if (to != null && now > to) return false;
        return true;
    });
}

/* ------------------------------------------------------------------ */
/* 知情边界                                                             */
/* ------------------------------------------------------------------ */

/**
 * 规范化「该角色知道的事」。
 * @param {Array<{fact?: any, fromStage?: any}>} rows
 */
export function niNormalizeKnowledgeRows(rows) {
    if (!Array.isArray(rows)) return [];
    const out = [];
    for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        const fact = String(row.fact ?? '').trim();
        if (!fact) continue;
        out.push({ fact, fromStage: niNormalizeExitStage(row.fromStage) });
    }
    return out;
}

/** 当前阶段该角色已经知道的事 */
export function niFilterKnowledgeByStage(rows, stageIdx) {
    const list = niNormalizeKnowledgeRows(rows);
    const now = parseInt(stageIdx, 10);
    if (!Number.isFinite(now) || now < 1) {
        return list.filter(row => row.fromStage == null);
    }
    return list.filter(row => row.fromStage == null || now >= row.fromStage);
}

/* ------------------------------------------------------------------ */
/* 出场索引（只读）                                                     */
/* ------------------------------------------------------------------ */

/** 取命中位置前后一小段，用「…」包住 */
export function niExtractHitSnippet(text, name, { pad = 18 } = {}) {
    const hay = String(text ?? '');
    const needle = String(name ?? '').trim();
    if (!hay || !needle) return '';
    const at = hay.toLowerCase().indexOf(needle.toLowerCase());
    if (at < 0) return '';
    const start = Math.max(0, at - pad);
    const end = Math.min(hay.length, at + needle.length + pad);
    const body = hay.slice(start, end).replace(/\s+/g, ' ').trim();
    return `${start > 0 ? '…' : ''}${body}${end < hay.length ? '…' : ''}`;
}

/**
 * 取出角色可用的别名文本（去空、去重、去掉与本名相同的）。
 * @param {object} char
 * @returns {string[]}
 */
export function niCollectCharAliasTexts(char) {
    const name = String(char?.name || '').trim();
    const list = Array.isArray(char?.aliases) ? char.aliases : [];
    const out = [];
    for (const item of list) {
        const text = String(item?.text ?? item?.name ?? item ?? '').trim();
        if (!text) continue;
        if (name && text === name) continue;
        if (out.includes(text)) continue;
        out.push(text);
    }
    return out;
}

/** 本名 + 全部别名 + 全部身份名，给「出场索引」「在场判定」用 */
export function niCollectCharNames(char) {
    const name = String(char?.name || '').trim();
    const out = name ? [name] : [];
    for (const text of niCollectCharAliasTexts(char)) {
        if (!out.includes(text)) out.push(text);
    }
    for (const label of niCollectCharIdentityLabels(char)) {
        if (!out.includes(label)) out.push(label);
    }
    return out;
}

/**
 * 把用户输入的「老祖、血刀老祖」拆成去重数组。
 * 支持顿号/逗号/分号/斜杠/空白分隔。
 */
export function niNormalizeAliasInput(value) {
    return String(value ?? '')
        .split(/[、,，;；/|｜\s]+/)
        .map((v) => v.trim())
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i);
}

/**
 * 多个称呼一起数命中：长词优先，命中过的片段打码，
 * 这样「血刀老祖」不会被「老祖」重复计一遍。
 * @returns {{ hits: number, perTerm: Record<string, number> }}
 */
export function niCountTermHits(text, terms = []) {
    const source = String(text || '').toLowerCase();
    const list = (Array.isArray(terms) ? terms : [])
        .map((v) => String(v ?? '').trim())
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .sort((a, b) => b.length - a.length);
    const perTerm = {};
    let hits = 0;
    if (!source || !list.length) return { hits, perTerm };
    let hay = source;
    for (const term of list) {
        const needle = term.toLowerCase();
        if (!needle) continue;
        let count = 0;
        let from = 0;
        for (;;) {
            const at = hay.indexOf(needle, from);
            if (at < 0) break;
            count++;
            hay = hay.slice(0, at) + '\u0000'.repeat(needle.length) + hay.slice(at + needle.length);
            from = at + needle.length;
        }
        if (count) {
            perTerm[term] = count;
            hits += count;
        }
    }
    return { hits, perTerm };
}

/* ------------------------------------------------------------------ */
/* 多身份：同一个人在不同阶段以不同身份出现                              */
/* ------------------------------------------------------------------ */

/**
 * 归一化「多身份」行。
 * 每行 = { label, fromStage, toStage, secret, revealAt }
 * - label 为空的行直接丢弃
 * - fromStage 空 = 从开头；toStage 空 = 一直到结尾
 * - secret = 这层身份本身是秘密，revealAt 之前不点破它和本名的关系
 * @param {Array} rows
 */
export function niNormalizeIdentityRows(rows) {
    if (!Array.isArray(rows)) return [];
    const out = [];
    for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        const label = String(row.label ?? row.name ?? '').trim();
        if (!label) continue;
        const fromStage = niNormalizeExitStage(row.fromStage);
        const toRaw = parseInt(row.toStage, 10);
        const toStage = Number.isFinite(toRaw) && toRaw >= 1 ? toRaw : null;
        const revealRaw = parseInt(row.revealAt, 10);
        const revealAt = Number.isFinite(revealRaw) && revealRaw >= 1 ? revealRaw : null;
        out.push({
            label,
            fromStage,
            toStage,
            secret: row.secret === true || row.secret === 'true' || row.secret === 1 || row.secret === '1',
            revealAt,
        });
    }
    return out;
}

/** 只保留「当前阶段仍然成立」的身份；区间写反了自动交换 */
export function niFilterIdentitiesByStage(rows, stageIdx) {
    const list = niNormalizeIdentityRows(rows);
    const now = parseInt(stageIdx, 10);
    if (!Number.isFinite(now) || now < 1) return list.slice();
    return list.filter((row) => {
        let from = row.fromStage;
        let to = row.toStage;
        if (from != null && to != null && from > to) { const t = from; from = to; to = t; }
        if (from != null && now < from) return false;
        if (to != null && now > to) return false;
        return true;
    });
}

/**
 * 当前阶段的身份状态。
 * plain = 可以直说的身份；concealed = 还不能点破的秘密身份；
 * revealed = 已经揭晓、可以明说「就是本人」的秘密身份。
 */
export function niResolveIdentityState(rows, stageIdx) {
    const now = parseInt(stageIdx, 10);
    const active = niFilterIdentitiesByStage(rows, stageIdx);
    const plain = [];
    const concealed = [];
    const revealed = [];
    for (const row of active) {
        if (!row.secret) { plain.push(row); continue; }
        if (row.revealAt != null && Number.isFinite(now) && now >= row.revealAt) revealed.push(row);
        else concealed.push(row);
    }
    return { active, plain, concealed, revealed };
}

/** 全部身份名（给出场索引/在场判定） */
export function niCollectCharIdentityLabels(char) {
    const list = niNormalizeIdentityRows(char?.identities);
    const out = [];
    for (const row of list) {
        if (!out.includes(row.label)) out.push(row.label);
    }
    return out;
}
