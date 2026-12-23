// 玩法模式：给 AI 一段「这一局怎么玩」的写作取向说明。
//
// 这里只做提示词层面的软引导：不修改世界设定、角色、原著数据，也不改任何其他开关。
// 模式可以随时切换；关掉（off）时什么都不注入，行为和以前完全一样。
//
// 内置模式：
//   1. canon  「原著剧情」  —— 推原著剧情：跟着原著和当前节点走，不抢跑，不跳步。
//   2. free   「世界自由行」—— 在这个世界下自由游玩：剧情节点只作参考，去留由用户决定。
//   3. explore「日常探索」  —— 慢节奏：过日子、探索环境、和人物闲聊，不急着推主线。
//   4. drama  「群像关系」  —— 把镜头交给在场的人：各有立场与秘密，关系随互动变化。
//   5. custom 「自定义」    —— 用户自己写玩法说明。
//
// 每条提示词都带 [玩法模式 · 名称] 头尾，方便从注入一览里认出它来自本模块。

export const NI_PLAY_MODE_DEFAULT = 'off';

export const NI_PLAY_MODES = [
    {
        id: 'canon',
        label: '原著剧情',
        hint: '跟着原著和当前剧情节点走，不抢跑、不跳步',
        desc: '以原著情节与当前节点为大纲推进：人物、关系、世界观和关键事件尽量忠于原著；只向后演，不提前消费后文。用户明确做出不同行动时，以用户行动为准。',
        prompt: `[玩法模式 · 原著剧情]
请尽量贴合原著既定的走向来叙述：围绕当前剧情节点与已发生的原著事件推进，保持人物性格、人物关系、世界观和关键事件的原貌。
不要抢跑、跳步或提前揭示后文；用户没有主动改变方向时，顺着原著与当前节点自然演进。
当用户明确采取与原著不同的行动时，以用户的行动为准，并如实写出随之而来的连锁后果，不要强行把剧情拉回原著。
[/玩法模式 · 原著剧情]`,
    },
    {
        id: 'free',
        label: '世界自由行',
        hint: '在这个世界下自由游玩，剧情节点只作参考',
        desc: '不要求跟随原著节点。把世界与人物当作开放舞台，用户想去哪里、改变什么，就顺着结果演下去；允许改写事件、关系与结局。',
        prompt: `[玩法模式 · 世界自由行]
把当前世界、角色与阶段资料当作开放舞台，而不是必须走完的剧本。剧情节点只作为背景参考，不必按原著顺序推进。
优先回应用户的行动和选择：世界与人物要对这些选择做出连贯、有后果的反应；允许用户改变事件、关系乃至结局，也允许自然发展新的支线。
引入新设定或新人物时，必须与已有设定兼容，不得凭空降低或抹除 <user> 已建立的身份、能力与主动权。
[/玩法模式 · 世界自由行]`,
    },
    {
        id: 'explore',
        label: '日常探索',
        hint: '慢下来：过日子、看风景、和人聊聊天',
        desc: '放慢主线节奏，多写环境氛围、生活细节与人物日常。用户不推动时，不主动引入重大转折。',
        prompt: `[玩法模式 · 日常探索]
放慢主线节奏，把笔墨放在环境氛围、生活细节、人物日常与探索反馈上。没有用户的推动时，不要主动引入重大转折或强推主线。
让角色保有自己的生活和情绪，以自然、生活化的方式回应用户的言行，偶尔留一些小小的悬念与可探索的线索。
[/玩法模式 · 日常探索]`,
    },
    {
        id: 'drama',
        label: '群像关系',
        hint: '把镜头交给在场的人，看关系怎么变',
        desc: '强调在场角色之间的互动：每人都有自己的目的、顾虑、立场与秘密，而不是只围着用户转。',
        prompt: `[玩法模式 · 群像关系]
把叙事重心放在在场角色之间的互动上：让每个重要角色都有自己的目的、顾虑、立场和秘密，并据此主动行动，而不是只围着 <user> 转。
多写对话、试探、误解、立场的摩擦与关系的渐变；冲突不必立刻解决，允许人物保留分歧。人物说出口的内容只能来自其自身经历与认知，不得替作者说明后台真相。
[/玩法模式 · 群像关系]`,
    },
];

export const NI_PLAY_MODE_CUSTOM = 'custom';

/** 所有可在界面上列出的模式（含「不使用」与「自定义」）。 */
export function niGetPlayModeOptions() {
    return [
        { id: NI_PLAY_MODE_DEFAULT, label: '不使用（默认）', hint: '不额外干预，按其余提示词原样运行' },
        ...NI_PLAY_MODES.map(m => ({ id: m.id, label: m.label, hint: m.hint })),
        { id: NI_PLAY_MODE_CUSTOM, label: '自定义', hint: '使用你下面写的玩法说明' },
    ];
}

export function niNormalizePlayMode(value) {
    const id = String(value ?? '').trim();
    if (id === NI_PLAY_MODE_DEFAULT || id === NI_PLAY_MODE_CUSTOM) return id;
    return NI_PLAY_MODES.some(m => m.id === id) ? id : NI_PLAY_MODE_DEFAULT;
}

export function niGetPlayModeMeta(id) {
    const mode = niNormalizePlayMode(id);
    if (mode === NI_PLAY_MODE_DEFAULT) {
        return { id: mode, label: '不使用（默认）', hint: '不额外干预，按其余提示词原样运行', desc: '不注入玩法提示词。' };
    }
    if (mode === NI_PLAY_MODE_CUSTOM) {
        return { id: mode, label: '自定义', hint: '使用你下面写的玩法说明', desc: '把你写在文本框里的内容包在 [玩法模式 · 自定义] 里发给 AI；留空则不注入。' };
    }
    return NI_PLAY_MODES.find(m => m.id === mode);
}

/** 生成这一轮要注入的玩法提示词；不使用或自定义留空时返回空字符串。 */
export function niBuildPlayModePrompt(value, customPrompt = '') {
    const mode = niNormalizePlayMode(value);
    if (mode === NI_PLAY_MODE_DEFAULT) return '';
    if (mode === NI_PLAY_MODE_CUSTOM) {
        const text = String(customPrompt ?? '').trim();
        if (!text) return '';
        return `[玩法模式 · 自定义]\n${text}\n[/玩法模式 · 自定义]`;
    }
    return NI_PLAY_MODES.find(m => m.id === mode)?.prompt || '';
}
