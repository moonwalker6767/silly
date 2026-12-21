// ============================================================
// 角色卡世界书（Lorebook）接入：让世界设定 / 文风既可以来自本扩展的提取结果，
// 也可以直接引用角色卡自带（或聊天、全局）世界书里的条目。
// 兼容多条目来源：新版 world_info.getSortedEntries()、旧版 loadWorldNames()+getWorldEntry()、
// 以及角色卡内嵌 character_book。
// ============================================================

export const NI_SOURCE_MODE_EXT = 'ext';
export const NI_SOURCE_MODE_LORE = 'lore';
export const NI_SOURCE_MODE_LORE_AI = 'lore-ai';
export const NI_SOURCE_MODE_BOTH = 'both';

// 世界 / 角色来源：
//   ext      —— 本扩展 AI 生成（结果会注入）
//   lore-ai  —— 以勾选的世界书条目为参考，再由 AI 生成（结果会注入）
//   lore     —— 直接使用角色卡世界书条目（酒馆自己注入，本扩展不再注入）
//   both     —— 兼容旧设置：本扩展 + 世界书一起注入
export const NI_SOURCE_MODE_OPTIONS = [
    { value: NI_SOURCE_MODE_EXT,      label: 'AI 生成（本扩展）' },
    { value: NI_SOURCE_MODE_LORE_AI,  label: '参考世界书条目，再由 AI 生成' },
    { value: NI_SOURCE_MODE_LORE,     label: '直接使用角色卡世界书（不注入）' },
];

export const NI_SOURCE_HINTS = {
    [NI_SOURCE_MODE_EXT]: '由下方按钮让 AI 从原著中提取设定。',
    [NI_SOURCE_MODE_LORE_AI]: 'AI 生成时会把勾选的世界书条目作为参考；请在下方勾选条目。',
    [NI_SOURCE_MODE_LORE]: '直接沿用酒馆已注入的世界书条目，本扩展不再重复注入。',
    [NI_SOURCE_MODE_BOTH]: '本扩展生成的设定与世界书条目会一起注入。',
};

// 角色人设来源（角色由 AI 从原著逐个提取，没有“参考世界书再生成”）
export const NI_CHAR_SOURCE_OPTIONS = [
    { value: NI_SOURCE_MODE_EXT,  label: 'AI 生成（本扩展）' },
    { value: NI_SOURCE_MODE_LORE, label: '直接使用角色卡世界书（不注入）' },
    { value: NI_SOURCE_MODE_BOTH, label: '本扩展 + 世界书一起注入' },
];

// 文风来源：
//   ai        —— AI 根据原文段落 / 粘贴范文生成（原有方式），生成结果会注入
//   lore-ai   —— 以勾选的世界书条目为范文，AI 归纳文风，结果会注入
//   preset-ai —— 以勾选的预设条目为范文，AI 归纳文风，结果会注入
//   direct    —— 直接把勾选的世界书 / 预设条目当作文风说明；这些条目酒馆本身已注入，本扩展不再重复注入
export const NI_STYLE_SOURCE_OPTIONS = [
    { value: 'ai',        label: 'AI 归纳文风（原文 / 范文）' },
    { value: 'lore-ai',   label: '参考世界书条目，AI 归纳' },
    { value: 'preset-ai', label: '参考预设条目，AI 归纳' },
    { value: 'direct',    label: '直接使用世界书 / 预设条目（不注入）' },
];

export const NI_PRESET_BOOK = '预设';

export function niNormalizeStyleSourceMode(value) {
    if (value === 'ext' || value === 'lore' || value === 'both' || value === 'lore-ai') return 'ai';
    return NI_STYLE_SOURCE_OPTIONS.some(o => o.value === value) ? value : 'ai';
}

// 读取当前聊天补全预设里的提示词条目（跳过无内容的分组标题）
export function niGetPresetEntries(getContext, promptManager = null) {
    const ctx = typeof getContext === 'function' ? getContext() : null;
    const lists = [
        ctx?.extensionSettings?.oai_settings?.prompts,
        ctx?.extensionSettings?.prompts,
        globalThis.extension_settings?.oai_settings?.prompts,
        promptManager?.prompts,
    ];
    const out = [];
    const seen = new Set();
    for (const list of lists) {
        let items = Array.isArray(list) ? list : null;
        if (!items && list && typeof list.getAll === 'function') { try { items = list.getAll(); } catch (_) { items = null; } }
        if (!Array.isArray(items)) continue;
        for (const item of items) {
            if (!item || item.marker === true) continue;
            const content = String(item.content ?? item.value ?? '').trim();
            if (!content) continue;
            const uid = `${NI_PRESET_BOOK}::${item.identifier ?? item.id ?? item.name ?? out.length}`;
            if (seen.has(uid)) continue;
            seen.add(uid);
            out.push({
                uid,
                book: NI_PRESET_BOOK,
                title: String(item.name ?? item.identifier ?? '未命名条目').trim() || '未命名条目',
                content,
                disabled: item.enabled === false,
            });
        }
        if (out.length) break;
    }
    return out;
}

export function niLoreEntryId(entry) {
    const book = String(entry?.book ?? entry?.world ?? entry?.file ?? '').trim();
    const uid = String(entry?.uid ?? entry?.id ?? '').trim();
    return book ? `${book}::${uid}` : uid;
}

function niNormalizeLoreEntry(raw, fallbackBook = '') {
    if (!raw || typeof raw !== 'object') return null;
    const content = String(raw.content ?? raw.text ?? '').trim();
    if (!content) return null;
    const book = String(raw.world ?? raw.file ?? raw.book ?? fallbackBook ?? '').trim();
    return {
        uid: niLoreEntryId({ ...raw, book }),
        book,
        title: String(raw.comment ?? raw.name ?? raw.title ?? '').trim() || '未命名条目',
        content,
        disabled: raw.disable === true || raw.enabled === false,
    };
}

// 读取当前所有可见的世界书条目（角色卡主世界书 + 聊天世界书 + 全局世界书 + 已选世界书）
export function niGetLorebookEntries(getContext) {
    const ctx = typeof getContext === 'function' ? getContext() : null;
    const out = [];
    const seen = new Set();
    const push = (entry, book = '') => {
        const normalized = niNormalizeLoreEntry(entry, book);
        if (!normalized || seen.has(normalized.uid)) return;
        seen.add(normalized.uid);
        out.push(normalized);
    };

    // ① 新版：world_info.getSortedEntries()
    const wi = ctx?.world_info || ctx?.worldInfo || globalThis.world_info;
    if (wi && typeof wi.getSortedEntries === 'function') {
        try {
            for (const entry of wi.getSortedEntries() || []) push(entry);
        } catch (e) { console.warn('[NI] getSortedEntries 失败:', e); }
    }

    // ② 旧版：loadWorldNames() + getWorldEntry(name, uid)
    if (!out.length && ctx && typeof ctx.loadWorldNames === 'function') {
        try {
            for (const name of ctx.loadWorldNames() || []) {
                const list = typeof ctx.getWorldEntryList === 'function' ? ctx.getWorldEntryList(name) : null;
                if (list && typeof list === 'object') {
                    for (const entry of Object.values(list)) push(entry, name);
                }
            }
        } catch (e) { console.warn('[NI] loadWorldNames 失败:', e); }
    }

    // ③ 角色卡内嵌 character_book
    if (!out.length && ctx) {
        const chid = Number(ctx.characterId);
        const char = Number.isInteger(chid) ? ctx.characters?.[chid] : null;
        const entries = char?.data?.character_book?.entries;
        if (Array.isArray(entries)) {
            for (const entry of entries) push(entry, char?.name || '角色卡');
        }
    }

    return out;
}

export function niNormalizeSourceMode(value) {
    if (value === NI_SOURCE_MODE_EXT || value === NI_SOURCE_MODE_LORE_AI || value === NI_SOURCE_MODE_LORE || value === NI_SOURCE_MODE_BOTH) return value;
    return NI_SOURCE_MODE_EXT;
}

export function niLoreSourceUsesExt(mode) {
    return mode === NI_SOURCE_MODE_EXT || mode === NI_SOURCE_MODE_LORE_AI || mode === NI_SOURCE_MODE_BOTH || !mode;
}

// 只有旧设置的 both 会由本扩展注入世界书；lore 模式由酒馆自己注入
export function niLoreSourceInjectsLore(mode) {
    return mode === NI_SOURCE_MODE_BOTH;
}

// lore / lore-ai / both 都需要用到选中的世界书条目
export function niLoreSourceUsesLore(mode) {
    return mode === NI_SOURCE_MODE_LORE || mode === NI_SOURCE_MODE_LORE_AI || mode === NI_SOURCE_MODE_BOTH;
}

// 把选中的条目拼成一段文本（注入或作为 AI 生成的参考）
export function niBuildLorebookText(entries, selectedIds, { header = '角色卡世界书' } = {}) {
    const selected = new Set(Array.isArray(selectedIds) ? selectedIds.map(String) : []);
    if (!selected.size) return '';
    const lines = (entries || [])
        .filter(entry => selected.has(String(entry.uid)))
        .map(entry => `【${entry.title}】\n${entry.content}`);
    if (!lines.length) return '';
    return `[${header}]\n${lines.join('\n\n')}\n[/${header}]`;
}

// 合并“本扩展内容”和“世界书内容”；本扩展内容允许带自己的 [标签]。
export function niMergeSourceTexts({ extText = '', loreText = '', mode = NI_SOURCE_MODE_EXT } = {}) {
    const parts = [];
    if (niLoreSourceUsesExt(mode) && extText.trim()) parts.push(extText.trim());
    if (niLoreSourceInjectsLore(mode) && loreText.trim()) parts.push(loreText.trim());
    return parts.join('\n\n');
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// 渲染条目选择器（多选）。onChange(selectedIds) 在每次勾选后触发。
export function niRenderLorebookPicker(container, entries, selectedIds, onChange) {
    if (!container) return;
    const selected = new Set(Array.isArray(selectedIds) ? selectedIds.map(String) : []);
    if (!entries.length) {
        container.innerHTML = '<div class="ni-lore-empty">未找到世界书条目。请先在角色卡或聊天中绑定世界书，再点击「刷新」。</div>';
        return;
    }
    container.innerHTML = `
        <div class="ni-lore-picker-head">
            <span class="ni-lore-count">已选 ${[...selected].filter(id => entries.some(e => String(e.uid) === id)).length} / ${entries.length} 条</span>
            <button type="button" class="ni-lore-pick-all">全选</button>
            <button type="button" class="ni-lore-pick-none">清空</button>
        </div>
        <div class="ni-lore-list">
            ${entries.map(entry => {
                const id = escapeHtml(entry.uid);
                const checked = selected.has(String(entry.uid)) ? 'checked' : '';
                const preview = escapeHtml(entry.content.replace(/\s+/g, ' ').slice(0, 80));
                const book = entry.book ? `<span class="ni-lore-book">${escapeHtml(entry.book)}</span>` : '';
                return `<label class="ni-lore-item${entry.disabled ? ' ni-lore-item-disabled' : ''}" title="${escapeHtml(entry.content.slice(0, 300))}">
                    <input type="checkbox" class="ni-lore-chk" value="${id}" ${checked}>
                    <span class="ni-lore-main"><span class="ni-lore-title">${escapeHtml(entry.title)} ${book}</span><span class="ni-lore-preview">${preview}</span></span>
                </label>`;
            }).join('')}
        </div>`;
    const emit = () => {
        const ids = [...container.querySelectorAll('.ni-lore-chk:checked')].map(input => input.value);
        const counter = container.querySelector('.ni-lore-count');
        if (counter) counter.textContent = `已选 ${ids.length} / ${entries.length} 条`;
        onChange?.(ids);
    };
    container.querySelectorAll('.ni-lore-chk').forEach(input => input.addEventListener('change', emit));
    container.querySelector('.ni-lore-pick-all')?.addEventListener('click', () => {
        container.querySelectorAll('.ni-lore-chk').forEach(input => { input.checked = true; });
        emit();
    });
    container.querySelector('.ni-lore-pick-none')?.addEventListener('click', () => {
        container.querySelectorAll('.ni-lore-chk').forEach(input => { input.checked = false; });
        emit();
    });
}
