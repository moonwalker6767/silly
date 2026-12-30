/**
 * Novel Injector - 小说上下文注入插件
 * 功能：上传小说 → 分段清洗压缩 → 提取剧情/角色 → 向量化 → 按阶段开关动态注入酒馆上下文
*/

import {
    renderExtensionTemplateAsync,
    getContext,
    extension_settings,
    saveMetadataDebounced,
} from '/scripts/extensions.js';

import {
    saveSettingsDebounced,
    cleanUpMessage,
    chat_metadata,
    eventSource,
    event_types,
    extractMessageFromData,
    getCurrentChatId,
    getRequestHeaders,
    messageFormatting,
    name1,
    substituteParams,
} from '/script.js';

import {
    promptManager,
} from '/scripts/openai.js';

import { Popup, POPUP_RESULT } from '/scripts/popup.js';
import { getPresetManager } from '/scripts/preset-manager.js';

import {
    NI_NOVEL_LIBRARY_PAGE_SIZE_DEFAULT,
    createStorageController,
    niEscAttr,
    niEscHtml,
    niSafeVectorFingerprint,
    niSafeVectorFingerprints,
} from './lib/storage-system.js';
import { createAutosaveController } from './lib/autosave-system.js';

import {
    NI_RAW_INJECTION_MAX_TOKENS_DEFAULT,
    niBuildStageInjectionPayload,
    niIsVectorInjectionDisabledByUser,
    niNormalizeRawInjectionMaxTokens,
    niNormalizeVectorInjectionPreference,
    niResolveDirectStageInjectionStages,
    niBuildTransbookStageDetailText,
    niResolvePausedTransbookPromptSlots,
    niResolveStageInjectionPlan,
    niSetVectorInjectionDisabledByUser,
    niShouldSyncRoleplayDepth,
} from './lib/injection-system.js';

import {
    bytesToVecs,
    cosineSim,
    createEmbeddingClient,
    createVectorController,
    createVectorRecallService,
    findVectorStageSourceMismatches,
    getVectorCompatibilityHint,
    isVectorRowCompatible,
    niBuildTbLightRecallContext,
    niBuildTbNodeVectorQuery,
    niBuildStageNodeVectorQuery,
    niBuildWeightedVectorQueries,
    niResolveVectorRecallStageScopes,
    niSelectRecentVectorMessageTexts,
    splitText,
    summarizeVectorCompatibility,
    vecToBuffer,
    vecToBytes,
} from './lib/vector-system.js';

import {
    NI_DEV_CURRENT_TEXT_LIMIT,
    NI_DEV_INJECTION_MAX_TOKENS_DEFAULT,
    NI_DEV_RECALL_TEXT_LIMIT,
    NI_PLOT_PAGE_SIZE_DEFAULT,
    NI_STAGE_SLOT_PAGE_SIZE_DEFAULT,
    NI_STAGE_PAGE_SIZE_DEFAULT,
    NI_UNASSIGNED_PAGE_SIZE_DEFAULT,
    captureCharacterMemory,
    capturePlotCheckpointMemory,
    getAllPlotsInStoryOrder,
    getAssignedStagesForChunk,
    mergeCharacterAliases,
    mergeCharacters,
    niComparePlotOrder,
    niBuildDeviationGuideFromSections,
    niBuildDeviationInjectionGuide,
    niBuildDeviationFactsContext,
    niBuildDeviationFactsContextText,
    niBuildDeviationFactsText,
    niBuildDeviationSectionsFromAnalysis,
    niBuildStageRuntimeIndex,
    niBuildListPaginationHtml,
    niBuildDevChatEntriesText,
    niDevIsCountableMessage,
    niDevMessageFloor,
    niDevMessageMesId,
    niDevMessageRole,
    niDevMessageText,
    niDevRangeLabel,
    niDevRangeProgressLabel,
    niEnsurePlotNodeId,
    niFiniteNumber,
    niHashShort,
    niMergeDeviationSections,
    niNormalizeDeviationFacts,
    niNormalizeDeviationFactHistory,
    niNormalizeStagePageSize,
    niReconcileDeviationFacts,
    niMergeDevMessagesByFloor,
    niMergeStageNodes,
    niNormalizeDeviationSections,
    niNormalizeDevRange,
    niNormalizeIncomingPlots,
    niParseDeviationGuideSections,
    niPlotChunkIdx,
    niPlotChunkOrder,
    niPlotManualOrder,
    niResolveStagePagination,
    niSortPlotsByStoryOrder,
    niPlotTypeRank,
    normalizePlotCollections,
    rebuildStageMapFromPlotStageIdx,
    restoreCharacterMemory,
    restorePlotCheckpointMemory,
    createStoryController,
} from './lib/story-data.js';

import {
    buildRechunkLayout,
    canUseDerivedModules,
    createCleaningController,
    fingerprintArrayBuffer as niFingerprintArrayBuffer,
} from './lib/cleaning-system.js';

import {
    createCleanRequestTools,
    createCleanRequestView,
} from './lib/clean-request.js';

import {
    PersistedRateQueue,
    concurrencyLimit,
    createChatCompletionResponseTools,
    createGlobalPromptTools,
    createNovelApiClient,
    createTavernPresetMessageTools,
    DynamicSemaphore,
    niApplyModelListToControls,
    niLoadModelList,
    niNormalizeGlobalPromptSource,
    runWithSemaphore,
} from './lib/api-system.js';

import {
    NI_TRANSBOOK_STAGE_PAGE_SIZE,
    createTransbookController,
    niResolveTransbookStagePagination,
} from './lib/transbook-system.js';

import {
    NI_PLAY_MODE_DEFAULT,
    niGetPlayModeOptions,
    niNormalizePlayMode,
    niGetPlayModeMeta,
    niBuildPlayModePrompt,
} from './lib/play-modes.js';

import { niBuildSourceAudit } from './lib/source-audit.js';

import {
    niExtractForeshadows,
    niBuildForeshadowInjectionText,
    niBuildSpacetimeAnchorText,
    niBuildGlobalRelationGraphText,
    niBuildPrequelInjectionText,
    niDistillPrequelPackFromState,
    niBuildPrequelDraftPrompt,
    niNormalizePrequelPack,
    niExtractPivotProseSlice,
    niExtractCharacterVoiceLines,
} from './lib/novel-fidelity.js';

import {
    createGenerationController,
    niBuildWorldInjectionText,
} from './lib/world-system.js';

import {
    NI_SOURCE_MODE_EXT,
    NI_CHAR_SOURCE_OPTIONS,
    NI_SOURCE_HINTS,
    NI_SOURCE_MODE_LORE_AI,
    NI_SOURCE_MODE_OPTIONS,
    niNormalizeSourceMode,
    NI_STYLE_SOURCE_OPTIONS,
    niNormalizeStyleSourceMode,
    niGetPresetEntries,
    niBuildLorebookText,
    niGetLorebookEntries,
    niMergeSourceTexts,
    niRenderLorebookPicker,
} from './lib/lorebook-system.js';

import {
    CLEAN_PROMPT,
    CLEAN_SOURCE_BOUNDARY_PROMPT,
    CLEAN_EXECUTION_PROMPT,
    DEV_PROMPT,
    GLOBAL_PROMPT,
    GLOBAL_TAIL_PROMPT,
    ROLEPLAY_PROMPT,
    ROLEPLAY_PROMPT_EVENT_HISTORY_LINE,
    ROLEPLAY_PROMPT_LEGACY_USER_EVENT_RULE,
    ROLEPLAY_PROMPT_USER_ROLE_LINES_TO_REMOVE,
    STYLE_PROMPT,
    TAVERN_TASK_FINAL_OVERRIDE_PROMPT,
    TAVERN_TASK_SWITCH_PROMPT,
    TB_DEFAULT_ADVANCE_PROMPT,
    TB_DEFAULT_IMMERSION_PROMPT,
    TB_DEFAULT_INFER_PROMPT,
    TB_DEFAULT_ONGOING_PROMPT,
    TB_DEFAULT_OPENING_PROMPT,
    TB_LEGACY_ADVANCE_PROMPT,
    TB_LEGACY_ONGOING_PROMPT,
    TB_LEGACY_OPENING_PROMPT,
    USER_SUB_BOUNDARY_PROMPT,
    WORLD_DEFAULT_CATEGORIES,
    WORLD_EXTRACT_PROMPT,
    WORLD_LENGTH_RETRIES,
    WORLD_RESPONSE_LENGTH,
    WORLD_SHRINK_PROMPT,
} from './lib/prompts.js';

import {
    NI_THEME_DEFAULT,
    NI_THEME_ROSE_MODERN,
    createThemeEditor,
    niApplyStatusbarTheme,
    niResolveStageInjectionUiState,
} from './lib/ui-system.js';

// ============================================================
// 常量
// ============================================================
const EXT_NAME = 'novel-injector';
const NI_USER_SUB_CHAT_META_KEY = 'novelInjectorUserSub';
const NI_USER_SUB_CHAT_MIGRATION_KEY = '_userSubChatConfigMigrationV1';
const NI_UPLOAD_ACCEPT = '.txt,.mobi';
const NI_UPLOAD_LABEL = '点击上传 .txt / .mobi 文件';
const NI_UPLOAD_HINT = '支持 .txt / .mobi，将按设定大小自动分段';

// 通过 Error stack trace 获取当前模块的实际路径
function _detectExtFolder() {
    try {
        const stack = new Error().stack || '';
        // 匹配形如 extensions/third-party/xxx/index.js 的路径
        const m = stack.match(/extensions\/([^/]+\/[^/]+)\/index\.js/);
        if (m) return m[1];
    } catch (_) {}
    return `third-party/${EXT_NAME}`;
}
const EXT_FOLDER = _detectExtFolder();
const DB_NAME = 'NovelInjectorVectors';
const DB_VERSION = 2;
const DB_STORE = 'chunks';
const DEFAULT_SETTINGS = {
    cleanKey: '',
    cleanUrl: 'https://api.openai.com/v1/chat/completions',
    cleanModel: 'gpt-4o',
    cleanStream: false,
    vecKey: '',
    vecUrl: 'https://api.openai.com/v1',
    vecModel: 'text-embedding-3-large',
    apiProfiles: [],      // [{id,name,cleanUrl,cleanKey,cleanModel,cleanStream,vecUrl,vecKey,vecModel}]
    apiProfileId: '',     // 旧版共用选择，仅用于升级时继承
    cleanApiProfileId: '', // 清洗（含文风）当前选用的方案
    vecApiProfileId: '',   // 向量化当前选用的方案
    // 向量块注入设置
    injDepth: 4,
    vecInjPos: 1,   // 0=主提示后 1=聊天内 2=主提示前
    vecInjRole: 0,  // 0=system 1=user 2=assistant
    recallTopK: 3,
    recallThresh: 0.5,
    vecMsgTag: '',       // 消息内容标签，留空=完整消息，有值则只提取该标签内文字
    vecMsgCount: 3,      // 召回时取近几条消息
    // 角色人设注入设置
    charInjPos: 2,   // 默认主提示前，人设通常放靠前
    charInjDepth: 4,
    charInjRole: 0,
    charAutoSleepEnabled: true, // 开启阶段时自动休眠本阶段正文未出现的角色人设
    charPageSize: NI_STAGE_PAGE_SIZE_DEFAULT,
    plotPageSize: NI_PLOT_PAGE_SIZE_DEFAULT,
    // 阶段剧情注入设置
    plotInjPos: 1,   // 默认聊天内
    plotInjDepth: 4,
    plotInjRole: 0,
    plotInjMaxTokens: NI_RAW_INJECTION_MAX_TOKENS_DEFAULT,
    stagePageSize: NI_STAGE_PAGE_SIZE_DEFAULT,
    stageSlotPageSize: NI_STAGE_SLOT_PAGE_SIZE_DEFAULT,
    unassignedPageSize: NI_UNASSIGNED_PAGE_SIZE_DEFAULT,
    novelLibraryPageSize: NI_NOVEL_LIBRARY_PAGE_SIZE_DEFAULT,
    transBookStagePageSize: NI_TRANSBOOK_STAGE_PAGE_SIZE,
    transBookNodePageSize: NI_STAGE_PAGE_SIZE_DEFAULT,
    // 偏差注入设置
    devPrompt: DEV_PROMPT,
    devInjPos: 2,    // 默认主提示前，作为分支现实约束
    devInjDepth: 0,
    devInjRole: 0,
    devInjMaxTokens: NI_DEV_INJECTION_MAX_TOKENS_DEFAULT, // 偏差注入单轮上限（约 1 token = 1.5 字）
    devAutoUpdateEnabled: false,
    devAutoUpdateEvery: 10,
    devManualMsgCount: 10,
    devAiOnly: true,      // 留台单条目判定与推演只读 AI 回复；偏差分析始终同时备注 AI 回复与用户输入
    devAnalyzeAiOnly: false, // 偏差分析「只读 AI 回复」：用户楼层不参与分析，只有用户楼层的段落直接标为已覆盖
    // 玩法模式：只追加一段写作取向提示词，不修改数据
    playMode: NI_PLAY_MODE_DEFAULT,
    playModeCustomPrompt: '',
    // 原著还原引擎：从已清洗数据本地计算，不额外调用 API；作为额外模式默认关闭
    fidelityEnabled: false,      // 总开关
    fidForeshadowEnabled: true,  // 伏笔雷达：未回收伏笔账本，防提前揭晓/烂尾
    fidVoiceEnabled: true,       // 角色原声台词：人设附带标志性对白，防 OOC
    fidRelGraphEnabled: true,    // 核心关系网：人物早已相识，防演成初见
    fidPivotProseEnabled: true,  // 名场面原文节选：pivot/星标节点附原著笔触
    prequelTitle: '',            // 前作书名（写系列第二部时填）
    prequelText: '',             // 前作遗产账本（JSON 或自由文本）
    relGraphCustom: '',          // 关系网补充条目（每行一条 A ↔ B：描述）
    globalPromptSource: 'builtin', // builtin=内置提示词 tavern=酒馆预设 none=不使用
    globalPromptPresetName: '', // 空值跟随前台；指定名称时读取该预设已保存的提示词
    globalPrompt: GLOBAL_PROMPT,
    globalTailPrompt: GLOBAL_TAIL_PROMPT,
    globalHeadInjPos: 2,
    globalHeadInjDepth: 0,
    globalHeadInjRole: 0,
    globalTailInjPos: 1,
    globalTailInjDepth: 0,
    globalTailInjRole: 0,
    chunkKb: 100,
    apiTimeoutMin: 15,  // 每段 API 请求超时时间
    apiRateLimit: 3,    // 每分钟最多请求次数
    apiConcurrency: 1,  // 清洗、阶段概括和角色 AI 人设共用的最大并发请求数；0按串行兼容
    cleanAutoResume: false, // 一轮清洗后仍有未完成分段时自动续跑，直到全部完成；完成后弹窗提醒
    vecRateLimit: 3,    // 向量化每分钟最多请求次数
    vecConcurrency: 1,  // 1=串行；>1=最大并发请求数；0按串行兼容
    vecBatchSize: 16,   // 每次 Embedding 请求批量提交的文本块数
    pluginEnabled: true,  // 插件总开关
    autoSaveEnabled: false, // 默认关闭，需用户手动开启
    topbarIconVisible: true, // 酒馆顶部栏图标显示开关
    themePreset: 'default',
    themePrimary: NI_THEME_DEFAULT.primary,
    themeSuccess: NI_THEME_DEFAULT.success,
    themePivot: NI_THEME_DEFAULT.pivot,
    themeWarning: NI_THEME_DEFAULT.warning,
    // 默认使用纸墨实底：米黄纸色护眼、深墨字清晰；跟随酒馆透明底时背景一花字就糊
    themeSurfaceFollowPreset: false,
    themeBorderless: false,
    themeCardless: false,
    themeStatusbarFollow: false,
    themeIconReplace: false,
    themeBackground: NI_THEME_ROSE_MODERN.background,
    themeText: NI_THEME_ROSE_MODERN.text,
    themeUserPresets: [],
    themePresetOverrides: {},
    themeDeletedPresetIds: [],
    vecInjDisabled: false, // 有向量数据但用户选择不调用向量注入
    vecInjDisabledByUser: false, // 仅用户主动点击关闭时为 true；旧设置残留不能屏蔽向量
    tbRestoreAfterPluginEnable: false,
    novelLibrary: [],     // 小说快照库 [{name, key, snapshot}]
    // 世界设定注入设置
    worldSourceMode: 'ext',   // 'ext'=AI生成 | 'lore-ai'=参考世界书再生成（旧 lore 值读取时迁移为 ext）
    charSourceMode: 'ext',    // 角色人设来源，同上
    worldLoreIds:   [],       // 选中的世界书条目 id
    worldInjPos:   2,   // 默认主提示前
    worldInjDepth: 4,
    worldInjRole:  0,
    // 文风注入设置
    styleSourceMode: 'ai',    // 'ai' | 'lore-ai' | 'preset-ai' | 'direct'
    styleLoreIds:   [],
    styleInjPos:    2,
    styleInjDepth:  4,
    styleInjRole:   0,
    styleSampleLen: 1000,
    styleChunkIdx:  0,
    styleMode:      'sample', // 'sample' | 'manual'
    userSubEnabled: false,
    userSubMode: 'replace', // 'replace'=替换原角人生 | 'play'=扮演原角本人
    userSubCharIdx: '',
    userSubAliases: [],
    userSubPromptReplace: null,
    userSubPromptPlay: null,
    userSubBoundaryPrompt: USER_SUB_BOUNDARY_PROMPT,
};

// ============================================================
// 运行时状态
// ============================================================
const S = {
    // 文件
    rawText: '',
    rawFileSize: 0,
    chunks: [],           // string[]
    chunkStatus: [],      // 'pending' | 'running' | 'done' | 'error'
    chunkResults: [],     // string[] — 清洗后的压缩文本
    chunkMeta: [],        // object[] — 每段原始 meta，用于续跑重建
    fileLoaded: false,
    fileFingerprint: '',  // 文件内容 SHA-256，避免仅凭文件名复用旧数据
    chunkKbUsed: 0,       // 当前清洗/分段数据对应的 KB 配置

    // 清洗
    cleanRunning: false,
    cleanDone: false,
    kbTimer: null,
    skipCurrentChunk: false,   // 用户点击"跳过本段"时置 true
    stopClean: false,          // 用户点击"暂停"时置 true

    // 结构化数据
    characters: [],       // {name, role, bio}[]
    plots: {              // main/sub/pivot
        main: [],
        sub: [],
        pivot: [],
    },

    // 阶段
    stageStates: {},      // {[stageIdx]: boolean} — 是否参与向量召回
    stageSummaries: {},   // {[stageIdx]: string} — 概括
    stageTitles: {},      // {[stageIdx]: string} — 阶段标题
    stageMap: {},         // {[plotPosition]: stageIdx} 主线+转折运行时位置映射；文件中以稳定 _nodeId 持久化
    stageMapN: 0,         // 用户划分的阶段总数

    // 向量
    vecDone: false,
    stageVecDone: {},     // {[stageIdx]: boolean} — 各阶段是否已向量化
    stageVecExpected: {}, // {[stageIdx]: number} — 各阶段完整向量块数
    stageVecSourceMismatch: {}, // {[stageIdx]: boolean} — 与当前向量配置来源不同，仅供诊断显示
    vecRecallExcluded: [],  // 「不再召回」列表：[{src, textKey, title, preview, at}]（v1.1.23）
    db: null,
    novelKey: '',         // IndexedDB 隔离 key，基于文件名
    heavyFileKey: '',     // 服务端重数据文件 key，基于用户快照名

    // 世界设定
    worldCategories: null,  // [{id, label, enabled, content}] — null 表示使用默认

    // 文风
    styleGuide: '',         // 生成的文风执行指南文本
    deviationGuide: '',     // 当前偏差注入文本
    devChangedFacts: '',     // 已改变事实：长期分支事实锚点
    devFacts: [],            // 结构化当前分支事实（含已失效历史条目）
    devFactHistory: [],      // 本地事实变更记录，不注入 AI
    devCurrentConstraint: '',// 当前偏差约束：每次偏差更新后替换
    devPreservedFacts: '',   // 仍保留的原著事实：每次偏差更新后替换
    devRunning: false,
    devAutoLastFloor: null,
    devCoveredFloor: 0,     // 当前偏差已顺序总结到第几楼
    devLastRange: null,     // 最近一次偏差分析范围，供重试复用

    // 注入
};

let niAutosave = null;

function niResetChunkDerivedState() {
    S.chunkStatus = S.chunks.map(() => 'pending');
    S.chunkResults = S.chunks.map(() => '');
    S.chunkMeta = [];
    S.cleanRunning = false;
    S.cleanDone = false;
    S.stopClean = false;
    S.skipCurrentChunk = false;
    S.characters = [];
    S.plots = { main: [], sub: [], pivot: [] };
    niResetStageVectorState();
}

function niResetStageVectorState() {
    S.stageStates = {};
    S.stageSummaries = {};
    S.stageTitles = {};
    S.stageMap = {};
    S.stageMapN = 0;
    S.chunkStageMap = null;
    S.vecDone = false;
    S.stageVecDone = {};
    S.stageVecExpected = {};
    S.stageVecSourceMismatch = {};
    S.vecRecallExcluded = [];
}

function niRechunkPreservingCompleted(kb) {
    const oldChunkStageMap = S.chunkStageMap;
    const layout = buildRechunkLayout({
        chunks: S.chunks,
        status: S.chunkStatus,
        results: S.chunkResults,
        meta: S.chunkMeta,
        kb,
        charsPerByte: S._charsPerByte || 0.5,
    });
    const { chunks, status, results, meta, preserved, pending, oldToNewChunkIdx } = layout;

    S.chunks = chunks;
    S.chunkStatus = status;
    S.chunkResults = results;
    S.chunkMeta = meta;
    S.cleanRunning = false;
    S.cleanDone = status.length > 0 && status.every(value => value === 'done');
    S.stopClean = false;
    S.skipCurrentChunk = false;

    ['main', 'sub', 'pivot'].forEach(type => {
        (S.plots[type] || []).forEach((plot, index) => {
            const oldChunkIdx = niPlotChunkIdx(plot, -1);
            if (!oldToNewChunkIdx.has(oldChunkIdx)) return;
            const oldId = niEnsurePlotNodeId(plot, type, index);
            const newChunkIdx = oldToNewChunkIdx.get(oldChunkIdx);
            const idParts = String(oldId).split(':');
            if (idParts.length >= 4 && Number(idParts[1]) === oldChunkIdx) {
                idParts[1] = String(newChunkIdx);
                plot._nodeId = idParts.join(':');
            }
            plot._chunkIdx = newChunkIdx;
        });
    });
    (S.characters || []).forEach(character => {
        const oldChunkIdx = Number(character?._firstChunkIdx);
        if (Number.isFinite(oldChunkIdx) && oldToNewChunkIdx.has(oldChunkIdx)) {
            character._firstChunkIdx = oldToNewChunkIdx.get(oldChunkIdx);
            delete character._characterId;
        }
        (character?.aliases || []).forEach(alias => {
            const aliasChunkIdx = Number(alias?._chunkIdx);
            if (Number.isFinite(aliasChunkIdx) && oldToNewChunkIdx.has(aliasChunkIdx)) {
                alias._chunkIdx = oldToNewChunkIdx.get(aliasChunkIdx);
            }
        });
    });
    const remappedPlotMemory = capturePlotCheckpointMemory(S);
    const remappedCharacterMemory = captureCharacterMemory(S);

    const remappedChunkStageMap = {};
    if (oldChunkStageMap) {
        Object.entries(oldChunkStageMap).forEach(([oldChunkIdx, stages]) => {
            const oldIdx = Number(oldChunkIdx);
            if (!oldToNewChunkIdx.has(oldIdx)) return;
            const values = stages instanceof Set ? [...stages] : (Array.isArray(stages) ? stages : []);
            remappedChunkStageMap[oldToNewChunkIdx.get(oldIdx)] = new Set(values.map(Number));
        });
    }
    S.chunkStageMap = Object.keys(remappedChunkStageMap).length ? remappedChunkStageMap : null;
    niRebuildStructuredDataFromChunks(remappedPlotMemory, remappedCharacterMemory);
    return {
        preserved,
        pending,
        oldToNewChunkIdx,
    };
}

function niResetNovelWorkspace() {
    S.rawText = '';
    S.rawFileSize = 0;
    S.chunks = [];
    S.fileLoaded = false;
    S.fileFingerprint = '';
    S.chunkKbUsed = 0;
    niResetChunkDerivedState();
    S.novelKey = '';
    S.heavyFileKey = '';
    S.worldCategories = null;
    S.styleGuide = '';
}

// ============================================================
// IndexedDB 封装
// ============================================================

// 兼容旧版本角色扮演提示词。
function niUpgradeRoleplayPrompt(cfg = extension_settings[EXT_NAME] || {}) {
    if (!cfg || typeof cfg.roleplayPrompt !== 'string') return false;
    let nextPrompt = cfg.roleplayPrompt;
    nextPrompt = nextPrompt.replaceAll(
        ROLEPLAY_PROMPT_LEGACY_USER_EVENT_RULE,
        ROLEPLAY_PROMPT_EVENT_HISTORY_LINE,
    );
    ROLEPLAY_PROMPT_USER_ROLE_LINES_TO_REMOVE.forEach(line => {
        nextPrompt = nextPrompt.replaceAll(line, '').replace(/\n{3,}/g, '\n\n');
    });
    if (nextPrompt === cfg.roleplayPrompt) return false;
    cfg.roleplayPrompt = nextPrompt;
    return true;
}

function niLoadSettings() {
    extension_settings[EXT_NAME] = extension_settings[EXT_NAME] || {};
    const saved = extension_settings[EXT_NAME];
    if (Object.hasOwn(saved, 'cleanPromptMode')) {
        delete saved.cleanPromptMode;
        saveSettingsDebounced();
    }
    if (Object.prototype.hasOwnProperty.call(saved, 'styleInjEnabled')) {
        delete saved.styleInjEnabled;
        saveSettingsDebounced();
    }
    Object.keys(DEFAULT_SETTINGS).forEach(k => {
        if (saved[k] === undefined) saved[k] = DEFAULT_SETTINGS[k];
    });
    if (saved._paginationDefault20Initialized !== true) {
        if (Number(saved.stagePageSize) === 50) saved.stagePageSize = DEFAULT_SETTINGS.stagePageSize;
        saved.charPageSize = niNormalizeStagePageSize(saved.charPageSize, DEFAULT_SETTINGS.charPageSize);
        saved._paginationDefault20Initialized = true;
        saveSettingsDebounced();
    }
    if (saved._allPaginationDefault20Initialized !== true) {
        if (Number(saved.plotPageSize) === 30) saved.plotPageSize = DEFAULT_SETTINGS.plotPageSize;
        if (Number(saved.unassignedPageSize) === 50) saved.unassignedPageSize = DEFAULT_SETTINGS.unassignedPageSize;
        if (Number(saved.transBookStagePageSize) === 30) saved.transBookStagePageSize = DEFAULT_SETTINGS.transBookStagePageSize;
        if (Number(saved.transBookNodePageSize) === 40) saved.transBookNodePageSize = DEFAULT_SETTINGS.transBookNodePageSize;
        saved._allPaginationDefault20Initialized = true;
        saveSettingsDebounced();
    }
    if (saved._rawInjectionDefault32000Initialized !== true) {
        if (Number(saved.plotInjMaxTokens) === 8000) {
            saved.plotInjMaxTokens = DEFAULT_SETTINGS.plotInjMaxTokens;
        }
        saved._rawInjectionDefault32000Initialized = true;
        saveSettingsDebounced();
    }
    if (niNormalizeVectorInjectionPreference(saved)) saveSettingsDebounced();
    if (saved._charAutoSleepInitialized !== true) {
        saved.charAutoSleepEnabled = true;
        saved._charAutoSleepInitialized = true;
        saveSettingsDebounced();
    }
    niUpgradeLegacyTbDefaultPrompts(saved);
    if (niUpgradeRoleplayPrompt(saved)) saveSettingsDebounced();
    // v1.2.0 初版把默认主题换成了雾白；改回蔷薇默认，并把当时写入的雾白配色清掉
    if (saved.themePreset && !/^(default|light-green|dark-parchment|custom|user:.*)$/.test(String(saved.themePreset))) saved.themePreset = 'default';
    // 内置主题不再支持覆盖记录（覆盖会弄丢 modern 标记），旧记录整体清掉
    if (saved.themePresetOverrides && typeof saved.themePresetOverrides === 'object') {
        delete saved.themePresetOverrides;
        saveSettingsDebounced();
    }
    if ((saved.themePreset || 'default') === 'default' && String(saved.themePrimary || '').toUpperCase() === '#5B6CFF') {
        ['Primary', 'Success', 'Pivot', 'Warning', 'Background', 'Text'].forEach(k => { delete saved[`theme${k}`]; });
        saveSettingsDebounced();
    }
    // 纸墨护眼底色：旧版默认"跟随酒馆"= 透明底 + 全局文字阴影，酒馆背景一花字就看不清。
    // 老用户若仍是默认跟随、或底色/字色仍是旧默认值，则一次性换成纸墨实底（米黄纸 + 深墨字）；
    // 已手动改过底色/字色的用户保持原样，想跟随酒馆可在主题设置里重新打开。
    if (saved._themePaperSurfaceInitialized !== true) {
        const legacyBg = String(saved.themeBackground || '').trim().toUpperCase();
        const legacyTx = String(saved.themeText || '').trim().toUpperCase();
        const legacyBgHit = !legacyBg || legacyBg === '#FFFDFA' || legacyBg === '#FFFFFF' || legacyBg === '#FFF';
        const legacyTxHit = !legacyTx || legacyTx === '#000000' || legacyTx === '#000';
        if (saved.themeSurfaceFollowPreset !== false || legacyBgHit) {
            saved.themeSurfaceFollowPreset = false;
            saved.themeBackground = NI_THEME_ROSE_MODERN.background;
            saved.themeText = NI_THEME_ROSE_MODERN.text;
        } else if (legacyTxHit) {
            saved.themeText = NI_THEME_ROSE_MODERN.text;
        }
        saved._themePaperSurfaceInitialized = true;
        saveSettingsDebounced();
    }

    // 还原轻量运行状态与当前小说标识；持久化阶段索引由独立 stages 文件加载
    if (saved._stageStates) S.stageStates = saved._stageStates;
    if (saved._stageSummaries) S.stageSummaries = saved._stageSummaries;
    if (saved._stageTitles) S.stageTitles = saved._stageTitles;
    if (saved._novelKey) S.novelKey = saved._novelKey;
    if (saved._heavyFileKey) S.heavyFileKey = saved._heavyFileKey;
    if (saved._fileFingerprint) S.fileFingerprint = saved._fileFingerprint;
    if (saved._chunkKbUsed != null) S.chunkKbUsed = Number(saved._chunkKbUsed) || 0;
    if (saved._vecDone) S.vecDone = saved._vecDone;
    if (saved._stageVecDone) {
        S.stageVecDone = {};
        Object.entries(saved._stageVecDone).forEach(([k, v]) => {
            S.stageVecDone[Number(k)] = v;
        });
    }
    if (saved._stageVecExpected) {
        S.stageVecExpected = {};
        Object.entries(saved._stageVecExpected).forEach(([k, v]) => {
            const count = Math.max(0, parseInt(v, 10) || 0);
            if (count > 0) S.stageVecExpected[Number(k)] = count;
        });
    }
    // v1.1.23：「不再召回」列表（换书时由 niResetStageVectorState 清空，这里只恢复）
    if (Array.isArray(saved._vecRecallExcluded)) {
        S.vecRecallExcluded = saved._vecRecallExcluded.filter(entry =>
            entry && typeof entry === 'object' &&
            ((entry.src === null || entry.src === undefined) || Number.isFinite(Number(entry.src))) &&
            typeof entry.textKey === 'string'
        ).map(entry => ({
            src: (entry.src === null || entry.src === undefined) ? null : Number(entry.src),
            textKey: entry.textKey,
            title: String(entry.title || ''),
            preview: String(entry.preview || ''),
            at: Number(entry.at) || 0,
        }));
    }
    if (saved._cleanDone != null) S.cleanDone = saved._cleanDone;
    if (saved._worldCategories) {
        S.worldCategories = saved._worldCategories;
    }
    // 同步插件开关 UI
    niSyncPluginToggleUI();

    // 加载后用 stageMap 重新同步所有 plot 的 stageIdx
    // stageMap key = main/pivot 数组下标
    // 同时补全 _chunkIdx 映射，确保角色 _firstChunkIdx 能命中
    if (S.stageMapN > 0 && Object.keys(S.stageMap).length > 0) {
        const mainArr2 = S.plots.main || [];
        const pivotArr2 = S.plots.pivot || [];
        mainArr2.forEach((plot, i) => {
            const mapped = S.stageMap[i] ?? S.stageMap[String(i)];
            if (mapped !== undefined && plot.stageIdx == null) {
                plot.stageIdx = mapped; plot.stageLabel = `第 ${mapped} 阶段`;
            }
        });
        pivotArr2.forEach((plot, i) => {
            const ci = mainArr2.length + i;
            const mapped = S.stageMap[ci] ?? S.stageMap[String(ci)];
            if (mapped !== undefined && plot.stageIdx == null) {
                plot.stageIdx = mapped; plot.stageLabel = `第 ${mapped} 阶段`;
            }
        });
        const subArr2 = S.plots.sub || [];
        subArr2.forEach(plot => {
            const mapped = niResolveSubPlotStageIdx(plot);
            if (mapped !== null && plot.stageIdx == null) { plot.stageIdx = mapped; plot.stageLabel = `第 ${mapped} 阶段`; }
        });
        niSyncSubPlotStageAssignments();
    }

    syncSettingsToUI();
    niLoadPlotPagesFromChat();
    niLoadStagePageFromChat();
    niLoadDeviationStateFromChat({ allowLegacyMigration: true, collapsed: true });

    // 启动时从服务端拉取重数据
    if (S.novelKey) {
        niServerLoadHeavy(S.novelKey, S.heavyFileKey, {
            chunks: false,
            legacyStages: saved,
        }).then(ok => {
            if (!ok) return;
            // 重数据已还原，刷新需要它的 UI
            if (canUseDerivedModules(S)) {
                if (S.chunkStatus.length) {
                    q('#ni-chunk-info') && (q('#ni-chunk-info').style.display = 'block');
                    q('#ni-st-chunks') && (q('#ni-st-chunks').textContent = S.chunkStatus.length);
                    renderChunkList();
                }
                niSyncCleanButtonState();
                niLoadPlotPagesFromChat();
                renderPlots(); renderCharacters(); buildStages(); niRenderWorldSettings();
                const cfg = extension_settings[EXT_NAME] || (extension_settings[EXT_NAME] = {});
                cfg._stageStates = { ...(S.stageStates || {}) };
                saveSettingsDebounced();
            }
            // Bug修复④：启动拉取重数据后刷新文风 UI
            {
                const resEl = q('#ni-style-result');
                if (resEl) resEl.value = S.styleGuide || '';
                const wrap = q('#ni-style-result-wrap');
                if (wrap) wrap.style.display = S.styleGuide ? 'block' : 'none';
                niSyncDeviationResultUI({ collapsed: true });
            }
        }).catch(e => console.warn('[NI] 启动拉取重数据失败:', e));
    }

    // 从 IndexedDB 反查真实向量状态，避免轻量设置里的 vecDone 与本机向量库不一致
    if (S.novelKey) {
        niReconcileVecStateFromDb().then(hasVectors => {
            if (hasVectors || S.stageMapN > 0) {
                buildStages();
            }
        }).catch(() => {});
    }
}

// ============================================================
// 服务端文件存储
// 文件名格式：
// ni_<用户快照名拼音>_<随机key>_core.json
// ni_<用户快照名拼音>_<随机key>_chunks.json
// ni_<用户快照名拼音>_<随机key>_stages.json
// 写：POST /api/files/upload body={name, data}
// 读：GET /user/files/<name>
// 删：POST /api/files/delete body={path:"user/files/<name>"}
// ============================================================

// ============================================================
// API 方案：保存多套「端点 / Key / 模型」，一键切换
// ============================================================
const NI_API_PROFILE_FIELDS = {
    clean: ['cleanUrl', 'cleanKey', 'cleanModel', 'cleanStream'],
    vec:   ['vecUrl', 'vecKey', 'vecModel'],
};
const NI_API_PROFILE_INPUTS = {
    cleanUrl: '#ni-clean-url', cleanKey: '#ni-clean-key', cleanModel: '#ni-clean-model', cleanStream: '#ni-clean-stream',
    vecUrl: '#ni-vec-url', vecKey: '#ni-vec-key', vecModel: '#ni-vec-model',
};

// 浏览器空闲时再执行，避免拖慢首次打开
// 在向量卡片下方展示最近一次注入的原著片段，方便核对召回内容
function niShowVecRecall(text, meta = {}) {
    const view = q('#ni-vec-recall-view');
    const body = q('#ni-vec-recall-body');
    const raw = String(text || '').trim();
    niInjRecRecall(raw, meta);
    if (!view || !body) return;
    if (!raw) { view.hidden = true; return; }
    // 按“【…】”小节标题切分；没有标题就按空行切分
    const parts = raw.split(/\n(?=【[^】]{1,40}】)/).map(s => s.trim()).filter(Boolean);
    const items = (parts.length > 1 ? parts : raw.split(/\n{2,}/)).filter(s => s.trim());
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    body.innerHTML = items.map((item, i) => {
        const m = item.match(/^【([^】]{1,40})】\s*([\s\S]*)$/);
        const title = m ? m[1] : `片段 ${i + 1}`;
        const content = m ? m[2] : item;
        return `<div class="ni-vec-recall-item"><div class="ni-vec-recall-title">${esc(title)}</div><div class="ni-vec-recall-text">${esc(content.trim())}</div></div>`;
    }).join('');
    const count = q('#ni-vec-recall-count');
    if (count) count.textContent = `${items.length} 条`;
    view.hidden = false;
}

// ============================================================
// 注入一览：记录每轮真正发出去的注入内容，并预览下一轮将要注入的内容
// ============================================================
// 两种去向：
//   prompt —— 随本轮请求直接发给模型（输入栏里看不到）；
//   input  —— 填进输入栏，由用户决定是否发送（目前只有留台单的「推演」结果）。
const NI_INJ_TARGET_PROMPT = 'prompt';
const NI_INJ_TARGET_INPUT = 'input';
const NI_INJ_POS_LABEL = { 2: '主提示前', 0: '主提示后', 1: '聊天内' };
const NI_INJ_ROLE_LABEL = { 0: '系统', 1: '用户', 2: '助手' };
const NI_INJ_SLOT_META = {
    [`${EXT_NAME}_user_sub`]:           { title: '用户代入身份',          icon: 'ti-user-heart',   source: '设置 · 用户代入' },
    [`${EXT_NAME}_user_role_boundary`]: { title: '用户角色边界',          icon: 'ti-shield-check', source: '设置 · 用户代入' },
    [`${EXT_NAME}_play_mode`]:          { title: '玩法模式',              icon: 'ti-cards',        source: '设置 · 玩法模式' },
    [`${EXT_NAME}_vec`]:                { title: '向量召回片段',          icon: 'ti-search',       source: '处理 · 向量化' },
    [`${EXT_NAME}_plot`]:               { title: '阶段剧情（直注）',      icon: 'ti-book',         source: '阶段 / 处理 · 注入设置' },
    [`${EXT_NAME}_char`]:               { title: '角色人设',              icon: 'ti-users',        source: '角色 / 处理 · 注入设置' },
    [`${EXT_NAME}_world`]:              { title: '世界设定',              icon: 'ti-world',        source: '处理 · 注入设置' },
    [`${EXT_NAME}_dev`]:                { title: '剧情偏差约束',          icon: 'ti-compass',      source: '处理 · 前文偏差分析' },
    [`${EXT_NAME}_style`]:              { title: '文风执行指南',          icon: 'ti-brush',        source: '处理 · 文风' },
    [`${EXT_NAME}_tb_pick`]:            { title: '留台单 · 选定剧情条目', icon: 'ti-bookmark',     source: '留台单 → 选取条目注入', once: true },
    [`${EXT_NAME}_tb_advance`]:         { title: '穿书 · 开场 / 推进提示词', icon: 'ti-flag',      source: '留台单 / 状态栏 → 切换节点', once: true },
    [`${EXT_NAME}_tb_ongoing`]:         { title: '穿书 · 持续提示词',      icon: 'ti-repeat',       source: '设置 · 穿书模式' },
    [`${EXT_NAME}_spacetime`]:          { title: '原著还原 · 时空坐标',    icon: 'ti-map-pin',      source: '设置 · 原著还原' },
    [`${EXT_NAME}_foreshadow`]:         { title: '原著还原 · 伏笔雷达',    icon: 'ti-radar-2',      source: '设置 · 原著还原' },
    [`${EXT_NAME}_relgraph`]:           { title: '原著还原 · 核心关系网',  icon: 'ti-affiliate',    source: '设置 · 原著还原' },
    [`${EXT_NAME}_pivot_prose`]:        { title: '原著还原 · 名场面原文',  icon: 'ti-movie',        source: '设置 · 原著还原' },
    [`${EXT_NAME}_prequel`]:            { title: '原著还原 · 前作遗产账本', icon: 'ti-books',       source: '设置 · 原著还原' },
};
const NI_INJ_REC = { turn: 0, when: 0, items: [], recall: null, input: [] };
let _niInjRenderTimer = 0;
let _niInjTab = 'upcoming';
let _niInjAllOpen = false;

/** 通用注入与穿书注入是同一个事件里的两个监听器，1.5 秒内视为同一轮。 */
function niInjRecBeginTurn() {
    if (Date.now() - NI_INJ_REC.when > 1500) {
        NI_INJ_REC.turn += 1;
        NI_INJ_REC.when = Date.now();
        NI_INJ_REC.items = [];
        NI_INJ_REC.recall = null;
    }
    return NI_INJ_REC;
}

function niInjCountChars(text) {
    return String(text || '').replace(/\s/g, '').length;
}

function niInjRecAdd(key, content, pos, depth, role, extra = {}) {
    const text = String(content || '');
    if (!text.trim()) return;
    const rec = niInjRecBeginTurn();
    const meta = NI_INJ_SLOT_META[key] || { title: key, icon: 'ti-code', source: '' };
    const item = {
        key,
        target: NI_INJ_TARGET_PROMPT,
        title: meta.title,
        icon: meta.icon,
        source: meta.source,
        once: !!meta.once,
        pos: Number(pos),
        depth: Number(depth),
        role: Number(role),
        chars: niInjCountChars(text),
        content: text,
        note: extra.note || '',
        tokens: Number(extra.tokens) || 0,
        tokenBudget: Number(extra.tokenBudget) || 0,
    };
    const idx = rec.items.findIndex(it => it.key === key);
    if (idx >= 0) rec.items[idx] = item;
    else rec.items.push(item);
    niInjRenderSoon();
}

/** 向量召回结果：按「【…】」小节标题拆成条目，便于逐条查看。 */
function niInjSplitRecall(text) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    const parts = raw.split(/\n(?=【[^】]{1,40}】)/).map(s => s.trim()).filter(Boolean);
    const chunks = (parts.length > 1 ? parts : raw.split(/\n{2,}/)).filter(s => s.trim());
    return chunks.map((item, i) => {
        const m = item.match(/^【([^】]{1,40})】\s*([\s\S]*)$/);
        return {
            title: m ? m[1] : `片段 ${i + 1}`,
            text: (m ? m[2] : item).trim(),
        };
    });
}

function niInjRecRecall(text, meta = {}) {
    const raw = String(text || '').trim();
    if (!raw) return;
    const rec = niInjRecBeginTurn();
    rec.recall = {
        when: Date.now(),
        items: niInjSplitRecall(raw),
        chars: niInjCountChars(raw),
        meta: { ...meta },
    };
    niInjRenderSoon();
}

/** 输入栏记录不参与「轮次」归零：用户点推演结果时可能离上一轮很久。 */
function niInjRecInput(text, meta = {}) {
    const raw = String(text || '').trim();
    if (!raw) return;
    NI_INJ_REC.input.unshift({
        at: Date.now(),
        title: meta.title || '留台单 · 推演结果',
        content: raw,
        chars: niInjCountChars(raw),
    });
    if (NI_INJ_REC.input.length > 30) NI_INJ_REC.input.length = 30;
    niInjRenderSoon();
}

function niInjStageTitle(si) {
    const t = S.stageTitles?.[si];
    return (typeof t === 'string' && t.trim()) ? t.trim() : `第 ${Number(si) + 1} 阶段`;
}

function niInjBuildCharInjection(cfg) {
    if (!S.characters.length) return '';
    const userSubCfg = niGetUserSubConfig();
    const charLines = [];
    S.characters.forEach((c, idx) => {
        if (!c.name) return;
        if (c.enabled === false) return;
        if (niIsUserSubReplaceSelectedChar(idx, userSubCfg)) return;
        const isUserSubPlayChar = niIsUserSubSelectedChar(idx, userSubCfg) && niIsUserSubPlayMode(userSubCfg);
        const lines = isUserSubPlayChar
            ? [`[用户扮演原著角色资料：<user>（原著角色：${c.name}；${c.role || '其他'}）]`]
            : `[原著角色NPC：${c.name}（${c.role || '其他'}）]`;
        const showRaw = c.showRaw !== false;
        const showAi  = niGetCharAiShowEnabled(idx);
        const aiProfile = niGetCharAiProfile(idx);
        if (showAi && aiProfile) {
            if (typeof aiProfile === 'object') {
                const p = aiProfile;
                if (p.identity)    lines.push(`身份：${p.identity}`);
                if (p.appearance)  lines.push(`外貌：${p.appearance}`);
                if (p.personality) lines.push(`性格：${p.personality}`);
                if (p.relations)   lines.push(`关系：${p.relations}`);
            } else {
                lines.push(aiProfile);
            }
        } else if (showRaw) {
            if (c.identity)    lines.push(`身份：${c.identity}`);
            if (c.appearance)  lines.push(`外貌：${c.appearance}`);
            if (c.personality) lines.push(`性格：${c.personality}`);
            if (c.relations)   lines.push(`关系：${c.relations}`);
        }
        if (lines.length > 1) charLines.push(lines.join('\n'));
    });
    if (!charLines.length) return '';
    const charIntro = userSubCfg.userSubEnabled
        ? (niIsUserSubPlayMode(userSubCfg)
            ? '说明：以下为原著角色资料。标记为“用户扮演原著角色资料：<user>”的条目属于 <user> 的既有身份与人物基础，不是独立NPC；其他角色仍作为NPC演绎。'
            : '说明：以下为原著角色NPC资料。已由“用户代入角色”映射到 <user> 的原著角色不会在此处作为独立NPC发送；其他角色仍作为NPC演绎。')
        : '说明：以下原著角色默认作为故事中的独立NPC处理，不默认等同于 <user>；不要把原著角色经历、剧情事件、身份关系或原著角色曾经做出的选择自动映射到 <user>。';
    return niMergeSourceTexts({
        extText: `[原著角色人设]\n${charIntro}\n\n${charLines.join('\n\n')}\n[/原著角色人设]`,
        loreText: niBuildCharLoreText(),
        mode: cfg.charSourceMode,
    });
}

const NI_DEV_INJ_OPEN = '[当前剧情偏差约束]\n';
const NI_DEV_INJ_CLOSE = '\n[/当前剧情偏差约束]';

/**
 * 偏差注入的唯一出口：读取当前偏差分区，按单轮 Token 上限组装正文并包上外层标签。
 * 返回 null 表示当前没有偏差内容；实际注入与「即将注入」预览都走这里，保证看到的就是要发的。
 */
function niPlanDeviationInjection(cfg = {}) {
    const fullText = String(niGetDeviationGuideText({ preferUI: true }) || '').trim();
    if (!fullText) return null;
    const sections = niGetDeviationSections({ preferUI: true });
    const maxTokens = niNormalizeRawInjectionMaxTokens(
        cfg.devInjMaxTokens ?? DEFAULT_SETTINGS.devInjMaxTokens,
        DEFAULT_SETTINGS.devInjMaxTokens,
    );
    const plan = niBuildDeviationInjectionGuide(sections, {
        maxTokens,
        overheadChars: NI_DEV_INJ_OPEN.length + NI_DEV_INJ_CLOSE.length,
    });
    return {
        ...plan,
        fullText,
        maxTokens,
        wrapped: plan.text ? `${NI_DEV_INJ_OPEN}${plan.text}${NI_DEV_INJ_CLOSE}` : '',
    };
}

/** 下一轮将要注入的内容预览（只读，不产生任何副作用）。 */
function niInjBuildPreview() {
    const cfg = extension_settings[EXT_NAME] || {};
    const list = [];
    if (cfg.pluginEnabled === false) return { disabled: true, list };
    const safe = fn => { try { return fn(); } catch (e) { console.warn('[NI] 注入预览失败:', e); return null; } };
    const push = (key, content, pos, depth, role, note = '', status = 'planned') => {
        const meta = NI_INJ_SLOT_META[key] || { title: key, icon: 'ti-code', source: '' };
        const text = String(content || '');
        list.push({
            key, status, note,
            target: NI_INJ_TARGET_PROMPT,
            title: meta.title, icon: meta.icon, source: meta.source, once: !!meta.once,
            pos: Number(pos), depth: Number(depth), role: Number(role),
            chars: niInjCountChars(text),
            content: text,
        });
        return list[list.length - 1];
    };

    const tbOn = !!cfg.transBookMode;
    const immersionAppend = tbOn ? (safe(() => niTbGetImmersionAppend(cfg)) || '') : '';

    // ── 一次性：已排队、下次发送才生效 ──
    if (tbOn) {
        const pick = safe(() => niTbPeekPendingPickInjection()) || '';
        if (pick) push(`${EXT_NAME}_tb_pick`, pick, 1, 1, 0, '已在留台单选取，下次发送时注入一次', 'pending');
        const advance = safe(() => niTbPeekPendingAdvancePrompt()) || '';
        if (advance && !S.tbPaused) {
            push(`${EXT_NAME}_tb_advance`, advance + immersionAppend, 1, 1, 0, '切换节点后的一次性提示词，下次发送时注入一次', 'pending');
        }
    }

    // ── 每轮固定项 ──
    const userSub = safe(() => niBuildUserSubIdentityPrompt()) || '';
    if (userSub) push(`${EXT_NAME}_user_sub`, userSub, 0, 0, 0);
    const roleBoundary = safe(() => niBuildUserRoleBoundaryPrompt()) || '';
    if (roleBoundary) push(`${EXT_NAME}_user_role_boundary`, roleBoundary, 0, 0, 0);
    const playModePrompt = safe(() => niBuildPlayModePrompt(cfg.playMode, cfg.playModeCustomPrompt)) || '';
    if (playModePrompt) push(`${EXT_NAME}_play_mode`, playModePrompt, 0, 0, 0);

    // ── 向量召回：内容要发送时才能知道，这里只预告范围 ──
    const vecPos    = cfg.vecInjPos    ?? DEFAULT_SETTINGS.vecInjPos;
    const vecDepth  = cfg.injDepth     ?? DEFAULT_SETTINGS.injDepth;
    const vecRole   = cfg.vecInjRole   ?? DEFAULT_SETTINGS.vecInjRole;
    const plotPos   = cfg.plotInjPos   ?? DEFAULT_SETTINGS.plotInjPos;
    const plotDepth = cfg.plotInjDepth ?? DEFAULT_SETTINGS.plotInjDepth;
    const plotRole  = cfg.plotInjRole  ?? DEFAULT_SETTINGS.plotInjRole;
    const plan = safe(() => niResolveStageInjectionExecutionPlan(cfg));
    if (plan) {
        const cur = plan.vectorRecallScope?.currentStages || [];
        const hist = plan.vectorRecallScope?.historicalStages || [];
        if (!plan.vectorInjectionDisabled && (cur.length || hist.length)) {
            const scope = [
                cur.length ? `当前阶段：${cur.map(niInjStageTitle).join('、')}` : '',
                hist.length ? `历史阶段：${hist.map(niInjStageTitle).join('、')}` : '',
            ].filter(Boolean).join('；');
            push(`${EXT_NAME}_vec`, '', vecPos, vecDepth, vecRole, `发送时按最近几条对话召回，范围 → ${scope}。召回到的片段会显示在「向量召回」页。`);
        }
        if (plan.directStageInjectionStages.length) {
            const payload = safe(() => niBuildStageInjectionPayloadForPlan(plan, cfg));
            let note = `阶段：${plan.directStageInjectionStages.map(niInjStageTitle).join('、')}`;
            if (payload?.omittedStages?.length) note += `；超出 Token 上限未注入：${payload.omittedStages.map(niInjStageTitle).join('、')}`;
            push(`${EXT_NAME}_plot`, payload?.content || '', plotPos, plotDepth, plotRole, note);
        }
    }

    const charContent = safe(() => niInjBuildCharInjection(cfg)) || '';
    if (charContent) {
        push(`${EXT_NAME}_char`, charContent,
            cfg.charInjPos ?? DEFAULT_SETTINGS.charInjPos, cfg.charInjDepth ?? DEFAULT_SETTINGS.charInjDepth, cfg.charInjRole ?? DEFAULT_SETTINGS.charInjRole);
    }
    const worldContent = safe(() => niMergeSourceTexts({
        extText: niBuildWorldInjectionText(niGetWorldCategories()),
        loreText: niBuildWorldLoreText(),
        mode: cfg.worldSourceMode,
    })) || '';
    if (worldContent) {
        push(`${EXT_NAME}_world`, worldContent,
            cfg.worldInjPos ?? DEFAULT_SETTINGS.worldInjPos, cfg.worldInjDepth ?? DEFAULT_SETTINGS.worldInjDepth, cfg.worldInjRole ?? DEFAULT_SETTINGS.worldInjRole);
    }
    const devPlan = safe(() => niPlanDeviationInjection(cfg));
    if (devPlan?.wrapped) {
        const devItem = push(`${EXT_NAME}_dev`, devPlan.wrapped,
            cfg.devInjPos ?? DEFAULT_SETTINGS.devInjPos, cfg.devInjDepth ?? DEFAULT_SETTINGS.devInjDepth, cfg.devInjRole ?? DEFAULT_SETTINGS.devInjRole,
            devPlan.truncated ? devPlan.note : '');
        devItem.tokens = devPlan.estimatedTokens;
        devItem.tokenBudget = devPlan.maxTokens;
    }
    const styleIsDirect = cfg.styleSourceMode === 'direct';
    const styleExtGuide = styleIsDirect ? '' : (safe(() => (q('#ni-style-result')?.value || S.styleGuide || '').trim()) || '');
    if (styleExtGuide) {
        push(`${EXT_NAME}_style`, `[文风执行指南]\n${styleExtGuide}\n[/文风执行指南]`,
            cfg.styleInjPos ?? DEFAULT_SETTINGS.styleInjPos, cfg.styleInjDepth ?? DEFAULT_SETTINGS.styleInjDepth, cfg.styleInjRole ?? DEFAULT_SETTINGS.styleInjRole);
    }

    // ── 穿书持续提示词 ──
    if (tbOn) {
        if (S.tbPaused) {
            push(`${EXT_NAME}_tb_ongoing`, '', 1, 1, 0, '穿书提示词已暂停，发送时不注入；沉浸提示仍按自己的开关单独生效。');
        } else {
            const ongoing = safe(() => {
                const nodes = niGetTbNodes();
                const curNode = niTbGetInjectionNode(nodes) || nodes[0];
                if (!curNode) return '';
                const ongoingTpl = (cfg.tbOngoingPrompt || TB_DEFAULT_ONGOING_PROMPT).trim();
                return ongoingTpl
                    .replace(/{B_TITLE}/g, curNode.title)
                    .replace(/{B_BODY}/g,  curNode.body || '（暂无描述）') + immersionAppend;
            }) || '';
            if (ongoing) push(`${EXT_NAME}_tb_ongoing`, ongoing, 1, 1, 0);
            else if (immersionAppend) push(`${EXT_NAME}_tb_ongoing`, immersionAppend, 1, 1, 0, '当前没有可注入的剧情节点，只发送沉浸提示。');
        }
    }
    return { disabled: false, list };
}

function niInjFormatTarget(it) {
    if (it.target === NI_INJ_TARGET_INPUT) return '输入栏';
    const parts = [NI_INJ_POS_LABEL[it.pos] ?? `位置 ${it.pos}`];
    if (Number(it.pos) === 1) parts.push(`深度 ${it.depth}`);
    parts.push(NI_INJ_ROLE_LABEL[it.role] ?? '');
    return parts.filter(Boolean).join(' · ');
}

function niInjFormatTime(ts) {
    try {
        return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch (_) {
        return '';
    }
}

function niInjCardHtml(it, idx, { status = 'injected' } = {}) {
    const esc = s => niEscHtml(String(s ?? ''));
    const isInput = it.target === NI_INJ_TARGET_INPUT;
    const statusBadge = status === 'pending'
        ? '<span class="ni-iv-badge ni-iv-badge-pending">待发送 · 一次性</span>'
        : status === 'planned'
            ? (it.once
                ? '<span class="ni-iv-badge ni-iv-badge-planned">切换节点时才注入</span>'
                : '<span class="ni-iv-badge ni-iv-badge-planned">每轮自动</span>')
            : '<span class="ni-iv-badge ni-iv-badge-done">已发送</span>';
    const targetBadge = isInput
        ? '<span class="ni-iv-badge ni-iv-badge-target is-input"><i class="ti ti-keyboard"></i>输入栏</span>'
        : '<span class="ni-iv-badge ni-iv-badge-target is-prompt"><i class="ti ti-message-2"></i>提示词</span>';
    const metaParts = [
        isInput ? `填入时间 ${niInjFormatTime(it.at)}` : niInjFormatTarget(it),
        it.chars ? `${it.chars} 字` : '',
        it.tokens ? `约 ${Number(it.tokens).toLocaleString()} Token${it.tokenBudget ? ` · 上限 ${Number(it.tokenBudget).toLocaleString()}` : ''}` : '',
        it.source || '',
    ].filter(Boolean);
    const hasText = !!(it.content && it.content.trim());
    const body = hasText
        ? `<details class="ni-iv-detail"${_niInjAllOpen ? ' open' : ''}><summary>查看全文</summary><pre class="ni-iv-pre">${esc(it.content)}</pre></details>`
        : `<div class="ni-iv-nocontent">${esc(it.note || '发送后才会生成内容')}</div>`;
    const pendingLook = status === 'pending' || (status === 'planned' && it.once);
    return `<div class="ni-iv-card${pendingLook ? ' is-pending' : ''}" data-idx="${idx}">
      <div class="ni-iv-card-head">
        <span class="ni-iv-ico"><i class="ti ${it.icon || 'ti-code'}"></i></span>
        <span class="ni-iv-name">${esc(it.title)}</span>
        ${targetBadge}${statusBadge}
      </div>
      <div class="ni-iv-card-meta">${metaParts.map(p => `<span>${esc(p)}</span>`).join('')}</div>
      ${it.note && hasText ? `<div class="ni-iv-note">${esc(it.note)}</div>` : ''}
      ${body}
      ${hasText ? `<div class="ni-iv-actions"><button type="button" class="ni-iv-tool ni-iv-copy" data-copy="${idx}"><i class="ti ti-copy"></i>复制内容</button></div>` : ''}
    </div>`;
}

/** 召回插页的卡片列表：带分数分解时按「选中的块」逐条展示，否则退回按小节切分的文本。 */
function niInjRecallCardList(recall = NI_INJ_REC.recall) {
    const selected = recall?.meta?.debug?.selected;
    if (Array.isArray(selected) && selected.length) return selected;
    return recall?.items || [];
}

function niVecRecallTextKey(text) {
    return String(text || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function niVecRecallFmt(value) {
    return (Math.round(Number(value) * 100) / 100).toFixed(2);
}

/** 单条召回的分数拆解：语义 / 关键词 / 邻近 / 综合（综合 = 语义 + 关键词 + 邻近）。 */
function niVecRecallScoreParts(sel) {
    const parts = [`语义 ${niVecRecallFmt(sel.semanticScore)}`];
    if (Number(sel.keywordBonus) > 0) parts.push(`关键词 +${niVecRecallFmt(sel.keywordBonus)}`);
    if (sel.nodeBonus != null) {
        const bonus = Number(sel.nodeBonus) || 0;
        parts.push(`邻近 ${bonus >= 0 ? '+' : '−'}${niVecRecallFmt(Math.abs(bonus))}`);
    }
    parts.push(`综合 ${niVecRecallFmt((Number(sel.score) || 0) + (Number(sel.nodeBonus) || 0))}`);
    return parts;
}

/** 加入「不再召回」：按源段号（退回原文指纹）匹配，下一轮起生效。返回 false 表示已在列表中。 */
function niVecRecallExcludeSelected(sel) {
    if (!sel || typeof sel !== 'object') return false;
    if (!Array.isArray(S.vecRecallExcluded)) S.vecRecallExcluded = [];
    const rawSrc = sel.sourceChunkIdx;
    const src = (rawSrc === null || rawSrc === undefined || !Number.isFinite(Number(rawSrc))) ? null : Number(rawSrc);
    const textKey = niVecRecallTextKey(sel.text);
    const duplicated = S.vecRecallExcluded.some(entry =>
        (src !== null && Number.isFinite(Number(entry.src)) && Number(entry.src) === src) ||
        (textKey && entry.textKey === textKey));
    if (duplicated) return false;
    S.vecRecallExcluded.push({
        src,
        textKey,
        title: String(sel.label || ''),
        preview: textKey.slice(0, 60),
        at: Date.now(),
    });
    niSaveSettings();
    return true;
}

function niVecRecallRestoreExcluded(index) {
    const list = Array.isArray(S.vecRecallExcluded) ? S.vecRecallExcluded : [];
    if (!(index >= 0 && index < list.length)) return false;
    list.splice(index, 1);
    niSaveSettings();
    return true;
}

function niInjRecallHtml(recall) {
    const esc = s => niEscHtml(String(s ?? ''));
    const meta = recall.meta || {};
    const debug = (meta.debug && typeof meta.debug === 'object') ? meta.debug : null;
    const list = niInjRecallCardList(recall);
    const excludedList = Array.isArray(S.vecRecallExcluded) ? S.vecRecallExcluded : [];
    const metaParts = [
        list.length ? `${list.length} 条片段` : '',
        recall.chars ? `${recall.chars} 字` : '',
        niInjFormatTime(recall.when),
    ].filter(Boolean);
    const queryParts = [
        meta.msgCount ? `用最近 ${meta.msgCount} 条对话做查询` : '',
        meta.nodeTitle ? `锚定当前节点「${meta.nodeTitle}」` : '',
        Array.isArray(meta.keywords) && meta.keywords.length ? `关键词：${meta.keywords.slice(0, 8).join('、')}` : '',
    ].filter(Boolean);
    if (debug) {
        const queryTexts = Array.isArray(debug.queryTexts) ? debug.queryTexts : [];
        if (queryTexts.length > 1) {
            queryParts.push(`${queryTexts.length} 条查询引子逐条打分（权重 ${queryTexts.map(query => niVecRecallFmt(query.weight)).join(' / ')}）`);
        }
        if (Number.isFinite(debug.effThresh) || Number.isFinite(debug.historyEffThresh)) {
            const parts = [];
            if (Number.isFinite(debug.effThresh)) parts.push(`当前阶段 ${niVecRecallFmt(debug.effThresh)}`);
            if (Number.isFinite(debug.historyEffThresh)) parts.push(`前情 ${niVecRecallFmt(debug.historyEffThresh)}`);
            queryParts.push(`本轮及格线 ${parts.join('，')}（最高分偏低时自动放宽）`);
        }
        if (debug.excludedHits > 0) queryParts.push(`已按「不再召回」跳过 ${debug.excludedHits} 处命中`);
    }
    const items = list.map((item, i) => {
        const scoreChips = (debug && item.semanticScore != null)
            ? `<div class="ni-iv-score">${niVecRecallScoreParts(item).map(part => `<span class="ni-iv-chip">${esc(part)}</span>`).join('')}${item.pool === 'historical' ? '<span class="ni-iv-chip is-hist">前情</span>' : ''}</div>`
            : '';
        const title = (debug && item.label) ? item.label : item.title;
        return `<div class="ni-iv-card" data-idx="${i}">
      <div class="ni-iv-card-head">
        <span class="ni-iv-ico ni-iv-ico-vec"><i class="ti ti-search"></i></span>
        <span class="ni-iv-name">${esc(title)}</span>
        <span class="ni-iv-badge ni-iv-badge-target is-vec"><i class="ti ti-message-2"></i>已注入提示词</span>
      </div>
      ${scoreChips}
      <details class="ni-iv-detail"${_niInjAllOpen || list.length <= 3 ? ' open' : ''}><summary>查看全文</summary><pre class="ni-iv-pre">${esc(item.text)}</pre></details>
      <div class="ni-iv-actions">
        <button type="button" class="ni-iv-tool ni-iv-copy" data-copy="${i}"><i class="ti ti-copy"></i>复制内容</button>
        ${debug ? `<button type="button" class="ni-iv-tool ni-iv-exclude" data-exclude="${i}" title="这一段不再被向量召回，直到你在下方恢复它"><i class="ti ti-ban"></i>不再召回</button>` : ''}
      </div>
    </div>`;
    }).join('');
    const excludedHtml = excludedList.length
        ? `<div class="ni-iv-sec">不再召回（${excludedList.length}）· 点「恢复召回」后从下一轮起重新参与</div>${excludedList.map((entry, k) => `<div class="ni-iv-card ni-iv-card-muted" data-excluded="${k}">
      <div class="ni-iv-card-head">
        <span class="ni-iv-ico"><i class="ti ti-ban"></i></span>
        <span class="ni-iv-name">${esc(entry.title || '原著片段')}</span>
      </div>
      ${entry.preview ? `<div class="ni-iv-note">${esc(entry.preview)}…</div>` : ''}
      <div class="ni-iv-actions"><button type="button" class="ni-iv-tool ni-iv-restore" data-restore="${k}"><i class="ti ti-rotate"></i>恢复召回</button></div>
    </div>`).join('')}`
        : '';
    return `<div class="ni-iv-recall-meta">
        <div class="ni-iv-recall-stats">${metaParts.map(p => `<span>${esc(p)}</span>`).join('<i class="ni-iv-dot">·</i>')}</div>
        ${queryParts.length ? `<div class="ni-iv-recall-query">${queryParts.map(esc).join('；')}</div>` : ''}
      </div>${items || '<div class="ni-iv-empty">本轮没有召回任何片段。</div>'}${excludedHtml}`;
}

function niInjRender() {
    const page = q('#ni-pg-inject');
    if (!page) return;
    const body = q('#ni-iv-body');
    if (!body) return;
    const cfg = extension_settings[EXT_NAME] || {};
    const preview = niInjBuildPreview();
    const injected = NI_INJ_REC.items.filter(it => it.target === NI_INJ_TARGET_PROMPT);
    const pendingCount = preview.disabled ? 0 : preview.list.filter(it => it.status === 'pending').length;
    const plannedCount = preview.disabled ? 0 : preview.list.filter(it => it.status === 'planned').length;

    const stats = q('#ni-iv-stats');
    if (stats) {
        const rec = NI_INJ_REC.recall;
        stats.innerHTML = (cfg.pluginEnabled === false
            ? '<span class="ni-iv-stat is-warn"><i class="ti ti-power"></i>插件总开关已关闭，不会注入任何内容</span>'
            : [
                `<span class="ni-iv-stat"><i class="ti ti-send"></i>上一轮已注入 <b>${injected.length}</b> 项</span>`,
                `<span class="ni-iv-stat"><i class="ti ti-clock-hour-4"></i>下一轮：待发送 <b>${pendingCount}</b> 项 · 每轮自动 <b>${plannedCount}</b> 项</span>`,
                `<span class="ni-iv-stat"><i class="ti ti-search"></i>向量召回 <b>${rec ? niInjRecallCardList(rec).length : 0}</b> 条</span>`,
                `<span class="ni-iv-stat"><i class="ti ti-keyboard"></i>输入栏 <b>${NI_INJ_REC.input.length}</b> 次</span>`,
            ].join(''))
            + (NI_INJ_REC.when ? `<span class="ni-iv-stat ni-iv-stat-time"><i class="ti ti-history"></i>第 ${NI_INJ_REC.turn} 轮 · ${niInjFormatTime(NI_INJ_REC.when)}</span>` : '');
    }
    const budgetEl = q('#ni-iv-budget');
    if (budgetEl) {
        const budgetHtml = cfg.pluginEnabled === false ? '' : niInjBudgetHtml(preview);
        budgetEl.innerHTML = budgetHtml;
        budgetEl.hidden = !budgetHtml;
    }
    qa('#ni-pg-inject .ni-iv-tab').forEach(tab => {
        const name = tab.dataset.injTab;
        tab.classList.toggle('on', name === _niInjTab);
        const n = tab.querySelector('.ni-iv-tab-n');
        if (!n) return;
        const count = name === 'upcoming' ? (preview.disabled ? 0 : preview.list.length)
            : name === 'injected' ? injected.length
            : name === 'recall' ? (NI_INJ_REC.recall?.items.length || 0)
            : NI_INJ_REC.input.length;
        n.textContent = String(count);
        n.hidden = !count;
    });

    let html = '';
    if (_niInjTab === 'upcoming') {
        if (preview.disabled) {
            html = '<div class="ni-iv-empty"><i class="ti ti-power"></i>插件总开关已关闭，下一轮不会注入任何内容。</div>';
        } else if (!preview.list.length) {
            html = '<div class="ni-iv-empty"><i class="ti ti-send"></i>下一轮没有需要注入的内容。<br>在「处理」页完成清洗 / 向量化，或在角色、世界、文风、偏差模块填好资料后，这里会列出它们。</div>';
        } else {
            const pending = preview.list.filter(it => it.status === 'pending');
            const planned = preview.list.filter(it => it.status === 'planned');
            html = (pending.length
                ? `<div class="ni-iv-sec">已排队 · 下次发送时注入一次</div>${pending.map((it, i) => niInjCardHtml(it, preview.list.indexOf(it), { status: 'pending' })).join('')}`
                : '')
                + (planned.length
                    ? `<div class="ni-iv-sec">每轮自动注入</div>${planned.map(it => niInjCardHtml(it, preview.list.indexOf(it), { status: 'planned' })).join('')}`
                    : '');
        }
    } else if (_niInjTab === 'injected') {
        html = injected.length
            ? `<div class="ni-iv-sec">第 ${NI_INJ_REC.turn} 轮 · ${niInjFormatTime(NI_INJ_REC.when)} 实际发给模型的内容（已替换用户代入名称）</div>${injected.map((it, i) => niInjCardHtml(it, i)).join('')}`
            : '<div class="ni-iv-empty"><i class="ti ti-history"></i>这个页面还没有发送过消息。<br>发送一条消息后，这里会逐项列出实际注入提示词的内容。</div>';
    } else if (_niInjTab === 'recall') {
        html = NI_INJ_REC.recall
            ? niInjRecallHtml(NI_INJ_REC.recall)
            : '<div class="ni-iv-empty"><i class="ti ti-search"></i>还没有向量召回记录。<br>完成向量化并发送一条消息后，这里会按条列出召回的原著片段。</div>';
    } else {
        html = NI_INJ_REC.input.length
            ? `<div class="ni-iv-sec">从留台单填进输入栏的内容（不会被自动发送）</div>${NI_INJ_REC.input.map((it, i) => niInjCardHtml({
                ...it, target: NI_INJ_TARGET_INPUT, icon: 'ti-keyboard', source: '留台单 → 推演结果', pos: 0, depth: 0, role: 1,
            }, i)).join('')}`
            : '<div class="ni-iv-empty"><i class="ti ti-keyboard"></i>还没有往输入栏填过内容。<br>留台单「推演」出来的条目，点一下就会填进输入栏，由你决定是否发送。</div>';
    }
    body.innerHTML = html;
    const expandBtn = q('#ni-iv-expand');
    if (expandBtn) {
        const details = body.querySelectorAll('details.ni-iv-detail');
        expandBtn.hidden = !details.length;
        const lbl = expandBtn.querySelector('span');
        if (lbl) lbl.textContent = _niInjAllOpen ? '全部收起' : '全部展开';
    }
}

function niInjRenderSoon() {
    clearTimeout(_niInjRenderTimer);
    _niInjRenderTimer = setTimeout(() => {
        if (q('#ni-pg-inject')?.classList.contains('on')) niInjRender();
    }, 250);
}

// ── 本轮上下文预算：预设 + 世界书 + 本插件 ─────────────────────
// 只做粗算（1 Token ≈ 1.5 字，和偏差注入同一口径），用来观察三者的大致比例；
// 实际发送量由酒馆的提示词组装决定，这里不参与任何截断。
function niInjGetContextLimit() {
    try {
        if (typeof getMaxContextSize === 'function') {
            const n = Number(getMaxContextSize());
            if (Number.isFinite(n) && n > 0) return Math.round(n);
        }
    } catch (_) { /* 读不到就往下试 */ }
    try {
        const ctx = getContext() || {};
        const n = Number(ctx.maxContext ?? ctx.maxContextSize ?? ctx.contextSize ?? ctx.max_context ?? 0);
        if (Number.isFinite(n) && n > 0) return Math.round(n);
    } catch (_) { /* 读不到就算了 */ }
    return 0;
}

function niInjBuildBudget(preview) {
    const toTokens = chars => Math.round(Number(chars || 0) / 1.5);
    const countChars = text => String(text || '').replace(/\s/g, '').length;
    let presetChars = 0;
    let loreChars = 0;
    try {
        presetChars = (niGetPresetEntries(getContext, promptManager) || [])
            .filter(e => e && !e.disabled)
            .reduce((sum, e) => sum + countChars(e.content), 0);
    } catch (e) { console.warn('[NI] 上下文预算：预设统计失败', e); }
    try {
        loreChars = (niGetLorebookEntries(getContext) || [])
            .filter(e => e && !e.disabled)
            .reduce((sum, e) => sum + countChars(e.content), 0);
    } catch (e) { console.warn('[NI] 上下文预算：世界书统计失败', e); }
    const pluginChars = (preview?.list || []).reduce((sum, it) => sum + countChars(it.content), 0);
    const preset = toTokens(presetChars);
    const lore = toTokens(loreChars);
    const plugin = toTokens(pluginChars);
    const total = preset + lore + plugin;
    return { preset, lore, plugin, total, limit: niInjGetContextLimit() };
}

function niInjBudgetHtml(preview) {
    let b;
    try { b = niInjBuildBudget(preview); } catch (e) { console.warn('[NI] 上下文预算生成失败', e); return ''; }
    if (!b.total) return '';
    const fmt = n => Number(n).toLocaleString();
    const pctOfLimit = b.limit ? Math.round(b.total / b.limit * 1000) / 10 : null;
    const over = b.limit > 0 && b.total > b.limit;
    const denom = Math.max(b.total, b.limit || 0) || 1;
    const w = v => (v ? Math.max(1.5, v / denom * 100) : 0).toFixed(1);
    const pctTitle = pctOfLimit == null ? '上限未知' : `占上下文上限 ${pctOfLimit}%${over ? '（粗估已超）' : ''}`;
    const share = v => b.total ? Math.round(v / b.total * 100) : 0;
    return `<div class="ni-iv-budget-head">
        <span class="ni-iv-budget-title"><i class="ti ti-gauge"></i>本轮上下文预算（粗算）</span>
        <span class="ni-iv-budget-sum${over ? ' is-over' : ''}">合计约 <b>${fmt(b.total)}</b> Token${b.limit ? ` · ${pctTitle}` : ''}</span>
      </div>
      <div class="ni-iv-budget-bar" role="img" aria-label="预设 / 世界书 / 插件 的 Token 占比">
        <span class="ni-iv-budget-seg is-preset" style="width:${w(b.preset)}%"></span>
        <span class="ni-iv-budget-seg is-lore" style="width:${w(b.lore)}%"></span>
        <span class="ni-iv-budget-seg is-plugin" style="width:${w(b.plugin)}%"></span>
      </div>
      <div class="ni-iv-budget-rows">
        <span class="ni-iv-budget-row"><i class="ni-iv-budget-dot is-preset"></i>酒馆预设 <b>${fmt(b.preset)}</b> Token <em>占三项 ${share(b.preset)}%${pctOfLimit == null ? '' : ` · 上限 ${b.limit ? Math.round(b.preset / b.limit * 1000) / 10 : 0}%`}</em></span>
        <span class="ni-iv-budget-row"><i class="ni-iv-budget-dot is-lore"></i>世界书 <b>${fmt(b.lore)}</b> Token <em>占三项 ${share(b.lore)}%${pctOfLimit == null ? '' : ` · 上限 ${b.limit ? Math.round(b.lore / b.limit * 1000) / 10 : 0}%`}</em></span>
        <span class="ni-iv-budget-row"><i class="ni-iv-budget-dot is-plugin"></i>本插件 <b>${fmt(b.plugin)}</b> Token <em>占三项 ${share(b.plugin)}%${pctOfLimit == null ? '' : ` · 上限 ${b.limit ? Math.round(b.plugin / b.limit * 1000) / 10 : 0}%`}</em></span>
      </div>
      <div class="ni-iv-budget-note">按 1 Token ≈ 1.5 字粗算：预设与世界书只统计已启用条目；本插件为下一轮注入预览合计。未计入聊天记录，实际以酒馆最终组装为准。</div>`;
}

// ── 来源体检：把插件生成的 角色 / 世界设定 与现有资料做字面比对 ──
// 纯前端只读：不调用 AI、不改数据。用户点「以插件为准」只记下该来源条目，
// 以后不再提醒它；原文始终可以展开查看。
function niAuditGetMuted() {
    const cfg = extension_settings[EXT_NAME] || (extension_settings[EXT_NAME] = {});
    if (!Array.isArray(cfg.sourceAuditMuted)) cfg.sourceAuditMuted = [];
    return cfg.sourceAuditMuted;
}

function niAuditCurrentCard() {
    try {
        const ctx = getContext() || {};
        const idx = Number(ctx.characterId);
        const ch = Number.isInteger(idx) ? ctx.characters?.[idx] : null;
        const data = ch?.data || ch || null;
        if (!data) return null;
        return {
            name: data.name || ch?.name || '',
            description: data.description || '',
            personality: data.personality || '',
            scenario: data.scenario || '',
            mes_example: data.mes_example || '',
        };
    } catch (_) { return null; }
}

function niAuditMatchHtml(m) {
    const esc = niEscHtml;
    const tierCls = m.tier === 'duplicate' ? 'is-dup' : 'is-conflict';
    const tierLabel = m.tier === 'duplicate' ? '疑似重复' : '说法可能不一致';
    return `<div class="ni-audit-match">
      <div class="ni-audit-match-head">
        <span class="ni-audit-tier ${tierCls}">${tierLabel}</span>
        <span class="ni-audit-sim">相似度 ${Math.round((Number(m.similarity) || 0) * 100)}%</span>
        <span class="ni-audit-src">来源归属：${esc(m.book)} · ${esc(m.title)}（命中${esc(m.where)}）</span>
      </div>
      <div class="ni-audit-snippet">${esc(m.snippet)}</div>
      <div class="ni-audit-match-foot">
        <details class="ni-audit-raw"><summary>看来源原文</summary><pre>${esc(m.content)}</pre></details>
        <button type="button" class="ni-audit-mute" data-audit-mute="${esc(m.uid)}">以插件为准，不再提示</button>
      </div>
    </div>`;
}

function niAuditRowHtml(row) {
    const esc = niEscHtml;
    const kindLabel = row.kind === 'character' ? '角色' : '世界设定';
    const kindCls = row.kind === 'character' ? 'is-character' : 'is-world';
    const head = `<div class="ni-audit-row-head">
        <span class="ni-audit-kind ${kindCls}">${kindLabel}</span>
        <span class="ni-audit-name">${esc(row.name)}</span>
        ${row.enabled === false ? '<span class="ni-audit-off">未启用</span>' : ''}
        <span class="ni-audit-count">${row.matches.length ? `重合 ${row.matches.length} 条` : '字面未发现重合'}</span>
      </div>`;
    const body = row.matches.length
        ? row.matches.map(niAuditMatchHtml).join('')
        : '<div class="ni-audit-none">没有找到与角色卡 / 世界书字面重合的内容（不代表设定一定没冲突，仅为文字体检）。</div>';
    return `<section class="ni-audit-row">${head}
      <details class="ni-audit-generated"><summary>看插件生成内容</summary><pre>${esc(row.text)}</pre></details>
      ${body}
    </section>`;
}

function niAuditRender() {
    const sumEl = q('#ni-audit-summary');
    const listEl = q('#ni-audit-list');
    if (!sumEl || !listEl) return;
    const characters = S.characters || [];
    const categories = niGetWorldCategories() || [];
    const checkChars = characters.filter(c => c && String(c.name || '').trim());
    const checkCats = categories.filter(c => String(c?.content || '').trim());
    if (!checkChars.length && !checkCats.length) {
        sumEl.textContent = '还没有可体检的插件内容。先在「角色」或「世界设定」里生成内容，再来这里检查。';
        listEl.innerHTML = '';
        return;
    }
    let loreEntries = [];
    try { loreEntries = niGetLorebookEntries(getContext) || []; } catch (_) {}
    const card = niAuditCurrentCard();
    let audit;
    try {
        audit = niBuildSourceAudit({
            characters,
            categories,
            loreEntries,
            card,
            muted: niAuditGetMuted(),
        });
    } catch (e) {
        console.error('[NI] 来源体检失败:', e);
        sumEl.textContent = '来源体检计算失败：' + (e?.message || e);
        listEl.innerHTML = '';
        return;
    }
    const activeLore = loreEntries.filter(e => e && !e.disabled && String(e.content || '').trim()).length;
    const cardNote = card && (card.description || card.personality || card.scenario || card.mes_example) ? '、当前角色卡' : '';
    sumEl.textContent = `检查了 ${checkChars.length} 个角色、${checkCats.length} 个世界设定分类，和 ${activeLore} 条已启用的世界书条目${cardNote} 做了字面比对：`
        + (audit.counts.duplicate || audit.counts.conflict
            ? `发现 ${audit.counts.duplicate} 处疑似重复、${audit.counts.conflict} 处说法可能不一致。`
            : '没有发现明显的字面重合。')
        + (audit.rows.some(r => r.matches.length) ? '（相似度是粗判，请点开原文确认）' : '');
    listEl.innerHTML = audit.rows.length
        ? audit.rows.map(niAuditRowHtml).join('')
        : '<div class="ni-audit-empty">没有可比较的内容。</div>';
}

function niAuditOpen() {
    const modal = q('#ni-audit-modal');
    if (!modal) return;
    niAuditRender();
    modal.style.display = 'flex';
}

function niInjGetTabList() {
    if (_niInjTab === 'upcoming') {
        const preview = niInjBuildPreview();
        return preview.disabled ? [] : preview.list;
    }
    if (_niInjTab === 'injected') return NI_INJ_REC.items.filter(it => it.target === NI_INJ_TARGET_PROMPT);
    if (_niInjTab === 'recall') return niInjRecallCardList();
    return NI_INJ_REC.input;
}

function niInjCopyFallback(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (_) { /* 忽略 */ }
    ta.remove();
}

function niInjToast(text) {
    const toast = q('#ni-iv-toast');
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove('show'), 1400);
}

/**
 * 跳到对话里的某一楼并短暂高亮。楼层号 = 酒馆消息 mesid。
 * 偏差事实的「来源：第 N 楼」与留台单的判定依据楼层共用；手机端会顺手收起扩展抽屉露出对话。
 */
function niScrollToFloor(floor) {
    const target = Number(floor);
    if (!Number.isInteger(target) || target < 0) return false;
    const closeDrawerOnMobile = () => {
        try {
            if (window.matchMedia?.('(max-width: 768px)')?.matches) {
                document.getElementById('extensionsMenuButton')?.click();
            }
        } catch (_) { /* 忽略：收不起抽屉不影响跳转 */ }
    };
    const flash = row => {
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
        row.classList.remove('ni-floor-flash');
        void row.offsetWidth;
        row.classList.add('ni-floor-flash');
        setTimeout(() => row.classList.remove('ni-floor-flash'), 2400);
        closeDrawerOnMobile();
        return true;
    };
    const row = document.querySelector(`#chat .mes[mesid="${target}"]`);
    if (row) return flash(row);
    // 楼层还没渲染到页面上（酒馆懒加载只渲染最近几楼）：让酒馆补渲染后再找
    try {
        const ctx = getContext();
        if (typeof ctx?.showMessageId === 'function') ctx.showMessageId(target);
    } catch (_) { /* 没有该接口时走下面的提示 */ }
    setTimeout(() => {
        const late = document.querySelector(`#chat .mes[mesid="${target}"]`);
        if (late) flash(late);
        else if (typeof toastr !== 'undefined') toastr.info(`第 ${target} 楼还没加载到页面上，请先在对话里加载更早的消息`);
    }, 300);
    return true;
}
window.niScrollToFloor = niScrollToFloor;

function niInjCopyText(text) {
    const done = () => niInjToast('已复制');
    try {
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(text).then(done, () => { niInjCopyFallback(text); done(); });
            return;
        }
    } catch (_) { /* 忽略，走兜底 */ }
    niInjCopyFallback(text);
    done();
}

function niInjClearRecords() {
    NI_INJ_REC.items = [];
    NI_INJ_REC.recall = null;
    NI_INJ_REC.input = [];
    NI_INJ_REC.when = 0;
    NI_INJ_REC.turn = 0;
    niInjRender();
}

window.niInjDebug = { rec: NI_INJ_REC, render: niInjRender, add: niInjRecAdd, recall: niInjRecRecall, input: niInjRecInput, preview: niInjBuildPreview };

function niDeferIdle(fn, timeout = 2000) {
    if (typeof window.requestIdleCallback === 'function') return window.requestIdleCallback(() => fn(), { timeout });
    return setTimeout(fn, 200);
}

// 抽屉打开时的入场动画（新版酒馆由酒馆自己切换抽屉，这里在点击后再补一次）
function niPlayAppOpenAnimation() {
    const appEl = document.getElementById('ni-app');
    if (!appEl) return;
    const icon = document.getElementById('ni_drawer_icon');
    const drawer = document.getElementById('ni_drawer_content');
    const isOpen = (icon && icon.classList.contains('openIcon')) || (drawer && drawer.classList.contains('openDrawer'));
    if (!isOpen) return;
    appEl.classList.remove('ni-app-open');
    void appEl.offsetWidth;
    appEl.classList.add('ni-app-open');
}

function niApiProfiles() {
    const cfg = extension_settings[EXT_NAME] || {};
    return Array.isArray(cfg.apiProfiles) ? cfg.apiProfiles : [];
}

// 清洗和向量化各记各的方案选择，互不影响
const NI_API_PROFILE_KIND_LABEL = { clean: '清洗', vec: '向量' };

function niApiProfileIdKey(kind) {
    return kind === 'vec' ? 'vecApiProfileId' : 'cleanApiProfileId';
}

// 这个方案里有没有保存过该用途的端点 / Key / 模型
function niApiProfileHasKind(profile, kind) {
    if (!profile) return false;
    return (NI_API_PROFILE_FIELDS[kind] || []).some(k =>
        k !== 'cleanStream' && typeof profile[k] === 'string' && profile[k].trim() !== '');
}

// 旧版本清洗和向量共用一个方案选择（apiProfileId），首次读取时让两边各自继承它
function niCurrentApiProfileId(kind) {
    const cfg = extension_settings[EXT_NAME] || {};
    const key = niApiProfileIdKey(kind);
    if (cfg[key] === undefined) {
        const legacy = cfg.apiProfileId || '';
        cfg[key] = niApiProfileHasKind(niApiProfiles().find(p => p.id === legacy), kind) ? legacy : '';
    }
    return cfg[key] || '';
}

function niRenderApiProfileSelects() {
    const cfg = extension_settings[EXT_NAME] || {};
    const list = niApiProfiles();
    qa('.ni-api-profile-sel').forEach(sel => {
        const kind = sel.closest('.ni-api-profile-row')?.dataset.apiKind || 'clean';
        const label = NI_API_PROFILE_KIND_LABEL[kind] || '清洗';
        const modelKey = kind === 'vec' ? 'vecModel' : 'cleanModel';
        const key = niApiProfileIdKey(kind);
        // 各自的下拉只列出保存过本用途信息的方案
        const usable = list.filter(p => niApiProfileHasKind(p, kind));
        let cur = niCurrentApiProfileId(kind);
        if (cur && !usable.some(p => p.id === cur)) cur = '';
        cfg[key] = cur;
        const emptyText = sel.classList.contains('ni-api-profile-mgr-sel') ? '— 未选用方案（保存时新建）—' : `— ${label} API 方案 —`;
        sel.innerHTML = [`<option value="">${emptyText}</option>`]
            .concat(usable.map(p => `<option value="${niEscAttr(p.id)}">${niEscHtml(p.name || '未命名')} · ${niEscHtml(p[modelKey] || '')}</option>`))
            .join('');
        sel.value = cur;
        sel.title = usable.length
            ? `切换${label} API 方案：只替换本用途的端点 / Key / 模型，不影响另一类 API`
            : `还没有保存过${label} API 方案：在下方 API 设置里填好后点「保存」`;
    });
}

// 方案操作结果直接显示在按钮旁边，不弹窗打断
function niApiProfileStatus(kind, text) {
    qa(`.ni-api-profile-row[data-api-kind="${kind}"] .ni-api-profile-status`).forEach(el => { el.textContent = text || ''; });
    clearTimeout(niApiProfileStatus._timer);
    niApiProfileStatus._timer = setTimeout(() => {
        qa('.ni-api-profile-status').forEach(el => { el.textContent = ''; });
    }, 4000);
}

function niApplyApiProfile(kind, id) {
    const cfg = extension_settings[EXT_NAME] || {};
    const key = niApiProfileIdKey(kind);
    const label = NI_API_PROFILE_KIND_LABEL[kind] || '清洗';
    const profile = niApiProfiles().find(p => p.id === id);
    cfg[key] = profile ? id : '';
    if (!profile) { niRenderApiProfileSelects(); return; }
    let touched = 0;
    (NI_API_PROFILE_FIELDS[kind] || []).forEach(k => {
        const val = profile[k];
        if (val === undefined || val === '') return;
        const el = q(NI_API_PROFILE_INPUTS[k]);
        if (!el) return;
        if (k === 'cleanStream') el.checked = !!val; else el.value = val;
        touched++;
    });
    niSaveSettings({ scheduleAutosave: false });
    niRenderApiProfileSelects();
    niApiProfileStatus(kind, touched
        ? `已切换到${label}方案「${profile.name || '未命名'}」`
        : `方案「${profile.name || '未命名'}」没有保存${label}用的端点 / Key / 模型`);
}

function niSaveApiProfile(kind, { asNew = false } = {}) {
    const cfg = extension_settings[EXT_NAME] || {};
    const key = niApiProfileIdKey(kind);
    const label = NI_API_PROFILE_KIND_LABEL[kind] || '清洗';
    const fields = NI_API_PROFILE_FIELDS[kind] || [];
    // 至少填了一项端点 / Key / 模型才允许保存，避免存出空方案
    const filled = fields.some(k => k !== 'cleanStream' && (q(NI_API_PROFILE_INPUTS[k])?.value || '').trim() !== '');
    if (!filled) { alert(`请先填写${label} API 的端点 / Key / 模型，再保存为方案。`); return; }
    if (!Array.isArray(cfg.apiProfiles)) cfg.apiProfiles = [];
    // 「另存为」总是新建；「保存」在下拉框选中了方案时覆盖它，否则新建
    let profile = asNew ? null : cfg.apiProfiles.find(p => p.id === cfg[key]) || null;
    const isNew = !profile;
    if (isNew) {
        const suggestion = (q(NI_API_PROFILE_INPUTS[kind === 'vec' ? 'vecModel' : 'cleanModel'])?.value || '').trim();
        const name = (prompt(`给这套${label} API 起个名字，例如：官方 / 中转站 / 本地`, '新建 API 方案', suggestion) || '').trim();
        if (!name) return;
        if (cfg.apiProfiles.length >= 20) { alert('最多保存 20 个方案。'); return; }
        profile = { id: `ap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`, name };
        cfg.apiProfiles.push(profile);
        cfg[key] = profile.id;
    }
    fields.forEach(k => {
        const el = q(NI_API_PROFILE_INPUTS[k]);
        if (!el) return;
        profile[k] = k === 'cleanStream' ? !!el.checked : (el.value || '').trim();
    });
    niSaveSettings({ scheduleAutosave: false });
    niRenderApiProfileSelects();
    niApiProfileStatus(kind, `已${isNew ? '新建并保存到' : '保存到'}${label}方案「${profile.name}」`);
}

function niRenameApiProfile(kind) {
    const cfg = extension_settings[EXT_NAME] || {};
    const profile = niApiProfiles().find(p => p.id === cfg[niApiProfileIdKey(kind)]);
    if (!profile) { niApiProfileStatus(kind, '请先在下拉框中选择一个方案'); return; }
    const name = (prompt('新的方案名称', '重命名方案', profile.name) || '').trim();
    if (!name) return;
    profile.name = name;
    niSaveSettings({ scheduleAutosave: false });
    niRenderApiProfileSelects();
    niApiProfileStatus(kind, `已重命名为「${name}」`);
}

function niDeleteApiProfile(kind) {
    const cfg = extension_settings[EXT_NAME] || {};
    const profile = niApiProfiles().find(p => p.id === cfg[niApiProfileIdKey(kind)]);
    if (!profile) { niApiProfileStatus(kind, '请先在下拉框中选择一个方案'); return; }
    if (!confirm(`删除方案「${profile.name}」？\n当前输入框里的端点 / Key 不会被改动。`)) return;
    cfg.apiProfiles = niApiProfiles().filter(p => p.id !== profile.id);
    if (cfg.cleanApiProfileId === profile.id) cfg.cleanApiProfileId = '';
    if (cfg.vecApiProfileId === profile.id) cfg.vecApiProfileId = '';
    niSaveSettings({ scheduleAutosave: false });
    niRenderApiProfileSelects();
    niApiProfileStatus(kind, `已删除方案「${profile.name}」`);
}

function niBindApiProfileControls($root) {
    if (!$root) return;
    const $app = $root;
    const kindOf = el => el.closest('.ni-api-profile-row')?.dataset.apiKind || 'clean';
    $app.on('change', '.ni-api-profile-sel', function() { niApplyApiProfile(kindOf(this), this.value); });
    $app.on('click', '.ni-api-profile-save', function() { niSaveApiProfile(kindOf(this)); });
    $app.on('click', '.ni-api-profile-save-as', function() { niSaveApiProfile(kindOf(this), { asNew: true }); });
    $app.on('click', '.ni-api-profile-rename', function() { niRenameApiProfile(kindOf(this)); });
    $app.on('click', '.ni-api-profile-delete', function() { niDeleteApiProfile(kindOf(this)); });
}

function niSaveSettings({ scheduleAutosave = true } = {}) {
    const cfg = extension_settings[EXT_NAME];
    cfg.cleanKey    = q('#ni-clean-key')?.value || cfg.cleanKey;
    cfg.cleanUrl    = q('#ni-clean-url')?.value || cfg.cleanUrl;
    cfg.cleanModel  = q('#ni-clean-model')?.value || cfg.cleanModel;
    cfg.cleanStream = q('#ni-clean-stream')?.checked ?? cfg.cleanStream;
    cfg.cleanAutoResume = q('#ni-clean-auto-resume')?.checked ?? cfg.cleanAutoResume;
    cfg.vecKey      = q('#ni-vec-key')?.value || cfg.vecKey;
    cfg.vecUrl      = q('#ni-vec-url')?.value || cfg.vecUrl;
    cfg.vecModel    = q('#ni-vec-model')?.value || cfg.vecModel;
    cfg.injDepth    = parseInt(q('#ni-inj-depth')?.value) || DEFAULT_SETTINGS.injDepth;
    cfg.vecInjPos   = parseInt(q('#ni-vec-inj-pos')?.value) ?? DEFAULT_SETTINGS.vecInjPos;
    cfg.vecInjRole  = parseInt(q('#ni-vec-inj-role')?.value) ?? DEFAULT_SETTINGS.vecInjRole;
    cfg.recallTopK  = parseInt(q('#ni-recall-topk')?.value) || DEFAULT_SETTINGS.recallTopK;
    cfg.recallThresh= parseFloat(q('#ni-recall-thresh')?.value) ?? DEFAULT_SETTINGS.recallThresh;
    cfg.vecMsgTag   = (q('#ni-vec-msg-tag')?.value || '').trim();
    cfg.vecMsgCount = parseInt(q('#ni-vec-msg-count')?.value) || DEFAULT_SETTINGS.vecMsgCount;
    cfg.charInjPos  = parseInt(q('#ni-char-inj-pos')?.value) ?? DEFAULT_SETTINGS.charInjPos;
    cfg.charInjDepth= parseInt(q('#ni-char-inj-depth')?.value) ?? DEFAULT_SETTINGS.charInjDepth;
    cfg.charInjRole = parseInt(q('#ni-char-inj-role')?.value) ?? DEFAULT_SETTINGS.charInjRole;
    cfg.charAutoSleepEnabled = q('#ni-char-auto-sleep-btn')
        ? q('#ni-char-auto-sleep-btn').classList.contains('on')
        : (cfg.charAutoSleepEnabled ?? DEFAULT_SETTINGS.charAutoSleepEnabled);
    cfg.charPageSize = Math.max(1, Math.min(200,
        parseInt(q('#ni-char-page-size')?.value ?? cfg.charPageSize, 10) || DEFAULT_SETTINGS.charPageSize
    ));
    cfg.plotInjPos  = parseInt(q('#ni-plot-inj-pos')?.value) ?? DEFAULT_SETTINGS.plotInjPos;
    cfg.plotInjDepth= parseInt(q('#ni-plot-inj-depth')?.value) ?? DEFAULT_SETTINGS.plotInjDepth;
    cfg.plotInjRole = parseInt(q('#ni-plot-inj-role')?.value) ?? DEFAULT_SETTINGS.plotInjRole;
    cfg.plotInjMaxTokens = niNormalizeRawInjectionMaxTokens(
        q('#ni-plot-inj-max-tokens')?.value ?? cfg.plotInjMaxTokens,
        DEFAULT_SETTINGS.plotInjMaxTokens,
    );
    cfg.stagePageSize = Math.max(1, Math.min(200,
        parseInt(q('#ni-stage-page-size')?.value ?? cfg.stagePageSize, 10) || DEFAULT_SETTINGS.stagePageSize
    ));
    cfg.novelLibraryPageSize = Math.max(1, Math.min(200,
        parseInt(q('#ni-lib-page-size')?.value ?? cfg.novelLibraryPageSize, 10) || DEFAULT_SETTINGS.novelLibraryPageSize
    ));
    cfg.devPrompt   = q('#ni-dev-pt-content')?.value || cfg.devPrompt || DEFAULT_SETTINGS.devPrompt;
    cfg.devInjPos   = niCfgInt('#ni-dev-inj-pos', DEFAULT_SETTINGS.devInjPos);
    cfg.devInjDepth = niCfgInt('#ni-dev-inj-depth', DEFAULT_SETTINGS.devInjDepth);
    cfg.devInjRole  = niCfgInt('#ni-dev-inj-role', DEFAULT_SETTINGS.devInjRole);
    cfg.devInjMaxTokens = niNormalizeRawInjectionMaxTokens(
        q('#ni-dev-inj-max-tokens')?.value ?? cfg.devInjMaxTokens,
        DEFAULT_SETTINGS.devInjMaxTokens,
    );
    cfg.devAutoUpdateEnabled = q('#ni-dev-auto-enabled')?.checked ?? (cfg.devAutoUpdateEnabled ?? DEFAULT_SETTINGS.devAutoUpdateEnabled);
    cfg.devAutoUpdateEvery = niCfgBoundInt('#ni-dev-auto-every', DEFAULT_SETTINGS.devAutoUpdateEvery, 1, 9999);
    cfg.devManualMsgCount = niCfgBoundInt('#ni-dev-manual-msg-count', DEFAULT_SETTINGS.devManualMsgCount, 1, 200);
    cfg.devAnalyzeAiOnly  = q('#ni-dev-ai-only')?.checked ?? (cfg.devAnalyzeAiOnly ?? DEFAULT_SETTINGS.devAnalyzeAiOnly);
    cfg.playMode = niNormalizePlayMode(q('#ni-play-mode')?.value ?? cfg.playMode ?? DEFAULT_SETTINGS.playMode);
    cfg.playModeCustomPrompt = q('#ni-play-mode-custom')?.value ?? cfg.playModeCustomPrompt ?? '';
    cfg.chunkKb     = parseInt(q('#ni-chunk-kb')?.value) || DEFAULT_SETTINGS.chunkKb;
    cfg.customPrompt    = q('#ni-pt-content')?.value || CLEAN_PROMPT;
    cfg.roleplayPrompt  = q('#ni-stage-pt-content')?.value || extension_settings[EXT_NAME]?.roleplayPrompt || ROLEPLAY_PROMPT;
    cfg.roleplayEnabled = q('#ni-stage-pt-enabled')?.checked ?? (extension_settings[EXT_NAME]?.roleplayEnabled !== false);
    if (q('#ni-global-source-tavern')?.checked) {
        cfg.globalPromptSource = 'tavern';
    } else if (q('#ni-global-source-builtin')?.checked) {
        cfg.globalPromptSource = 'builtin';
    } else if (q('#ni-global-source-none')?.checked) {
        cfg.globalPromptSource = 'none';
    } else {
        cfg.globalPromptSource = niNormalizeGlobalPromptSource(cfg.globalPromptSource);
    }
    cfg.globalPromptPresetName = q('#ni-global-preset-name')?.value ?? cfg.globalPromptPresetName ?? '';
    const _gp = q('#ni-global-pt-content')?.value;
    cfg.globalPrompt = (_gp && _gp.trim()) ? _gp : (extension_settings[EXT_NAME]?.globalPrompt ?? GLOBAL_PROMPT);
    cfg.globalTailPrompt = q('#ni-global-tail-pt-content')?.value ?? (extension_settings[EXT_NAME]?.globalTailPrompt ?? GLOBAL_TAIL_PROMPT);
    cfg.globalHeadInjPos = niCfgInt('#ni-global-head-inj-pos', DEFAULT_SETTINGS.globalHeadInjPos);
    cfg.globalHeadInjDepth = niCfgInt('#ni-global-head-inj-depth', DEFAULT_SETTINGS.globalHeadInjDepth);
    cfg.globalHeadInjRole = niCfgInt('#ni-global-head-inj-role', DEFAULT_SETTINGS.globalHeadInjRole);
    cfg.globalTailInjPos = niCfgInt('#ni-global-tail-inj-pos', DEFAULT_SETTINGS.globalTailInjPos);
    cfg.globalTailInjDepth = niCfgInt('#ni-global-tail-inj-depth', DEFAULT_SETTINGS.globalTailInjDepth);
    cfg.globalTailInjRole = niCfgInt('#ni-global-tail-inj-role', DEFAULT_SETTINGS.globalTailInjRole);
    cfg.apiTimeoutMin = Math.max(1, parseInt(q('#ni-api-timeout')?.value) || DEFAULT_SETTINGS.apiTimeoutMin);
    cfg.apiRateLimit  = Math.max(0, parseInt(q('#ni-rate-limit')?.value) ?? DEFAULT_SETTINGS.apiRateLimit);
    cfg.apiConcurrency = niCfgBoundInt('#ni-api-concurrency', DEFAULT_SETTINGS.apiConcurrency, 0, 99);
    cfg.vecRateLimit  = Math.max(0, parseInt(q('#ni-vec-rate-limit')?.value) ?? DEFAULT_SETTINGS.vecRateLimit);
    cfg.vecConcurrency = niCfgBoundInt('#ni-vec-concurrency', DEFAULT_SETTINGS.vecConcurrency, 0, 99);
    cfg.vecBatchSize = niCfgBoundInt('#ni-vec-batch-size', DEFAULT_SETTINGS.vecBatchSize, 1, 100);
    // 持久化运行时数据
    const nextNovelKey = S.novelKey || '';
    if ((cfg._novelKey || '') !== nextNovelKey) {
        delete cfg._stageMap;
        delete cfg._stageMapN;
        delete cfg._chunkStageMap;
    }
    cfg._stageStates   = S.stageStates;
    cfg._stageSummaries= S.stageSummaries;
    cfg._stageTitles   = S.stageTitles;
    cfg._novelKey      = nextNovelKey;
    cfg._heavyFileKey  = S.heavyFileKey;
    cfg._fileFingerprint = S.fileFingerprint;
    cfg._chunkKbUsed   = S.chunkKbUsed;
    cfg._vecDone       = S.vecDone;
    cfg._stageVecDone  = S.stageVecDone;
    cfg._stageVecExpected = S.stageVecExpected;
    cfg._vecRecallExcluded = Array.isArray(S.vecRecallExcluded) ? S.vecRecallExcluded : [];
    cfg._cleanDone     = S.cleanDone;
    cfg._worldCategories = niGetWorldCategories();
    niClearLegacyDeviationSettings();
    cfg.worldInjPos   = parseInt(q('#ni-world-inj-pos')?.value)   ?? DEFAULT_SETTINGS.worldInjPos;
    cfg.worldInjDepth = parseInt(q('#ni-world-inj-depth')?.value)  ?? DEFAULT_SETTINGS.worldInjDepth;
    cfg.worldInjRole  = parseInt(q('#ni-world-inj-role')?.value)   ?? DEFAULT_SETTINGS.worldInjRole;
    cfg.worldSourceMode = q('#ni-world-source-mode')?.value || cfg.worldSourceMode || DEFAULT_SETTINGS.worldSourceMode;

    // 文风设置
    cfg.styleInjPos   = parseInt(q('#ni-style-inj-pos2')?.value)   ?? DEFAULT_SETTINGS.styleInjPos;
    cfg.styleInjDepth = parseInt(q('#ni-style-inj-depth2')?.value)  ?? DEFAULT_SETTINGS.styleInjDepth;
    cfg.styleInjRole  = parseInt(q('#ni-style-inj-role2')?.value)   ?? DEFAULT_SETTINGS.styleInjRole;
    cfg.styleSourceMode = q('#ni-style-source-mode')?.value || cfg.styleSourceMode || DEFAULT_SETTINGS.styleSourceMode;
    cfg.charSourceMode  = q('#ni-char-source-mode')?.value  || cfg.charSourceMode  || DEFAULT_SETTINGS.charSourceMode;
    cfg.styleSampleLen= parseInt(q('#ni-style-sample-len')?.value) || DEFAULT_SETTINGS.styleSampleLen;
    cfg.styleChunkIdx = parseInt(q('#ni-style-chunk-sel')?.value)  || 0;
    cfg.styleMode     = q('#ni-style-mode')?.value                 ?? DEFAULT_SETTINGS.styleMode;
    // 原著还原引擎设置
    cfg.fidelityEnabled      = q('#ni-fidelity-chk')?.checked ?? (cfg.fidelityEnabled ?? DEFAULT_SETTINGS.fidelityEnabled);
    cfg.fidForeshadowEnabled = q('#ni-fid-foreshadow-chk')?.checked ?? (cfg.fidForeshadowEnabled ?? DEFAULT_SETTINGS.fidForeshadowEnabled);
    cfg.fidVoiceEnabled      = q('#ni-fid-voice-chk')?.checked ?? (cfg.fidVoiceEnabled ?? DEFAULT_SETTINGS.fidVoiceEnabled);
    cfg.fidRelGraphEnabled   = q('#ni-fid-relgraph-chk')?.checked ?? (cfg.fidRelGraphEnabled ?? DEFAULT_SETTINGS.fidRelGraphEnabled);
    cfg.fidPivotProseEnabled = q('#ni-fid-pivot-prose-chk')?.checked ?? (cfg.fidPivotProseEnabled ?? DEFAULT_SETTINGS.fidPivotProseEnabled);
    cfg.prequelTitle  = q('#ni-prequel-title')?.value ?? cfg.prequelTitle ?? '';
    cfg.prequelText   = q('#ni-prequel-text')?.value ?? cfg.prequelText ?? '';
    cfg.relGraphCustom = q('#ni-relgraph-custom')?.value ?? cfg.relGraphCustom ?? '';
    cfg.autoSaveEnabled = q('#ni-autosave-chk')?.checked ?? (cfg.autoSaveEnabled ?? DEFAULT_SETTINGS.autoSaveEnabled);

    saveSettingsDebounced();
    if (scheduleAutosave) niAutosave?.schedule();
    niInjRenderSoon();
}

// ============================================================
// 世界书来源（本扩展 / 角色卡世界书）
// ============================================================
let _niLoreEntriesCache = null;
let _niPresetEntriesCache = null;

function niLoreEntries({ refresh = false } = {}) {
    if (refresh || !_niLoreEntriesCache) {
        _niLoreEntriesCache = niGetLorebookEntries(getContext);
    }
    return _niLoreEntriesCache;
}

function niPresetEntries({ refresh = false } = {}) {
    if (refresh || !_niPresetEntriesCache) {
        _niPresetEntriesCache = niGetPresetEntries(getContext, promptManager);
    }
    return _niPresetEntriesCache;
}

function niBindSourceModeSelect(selectId, onChange, options = NI_SOURCE_MODE_OPTIONS) {
    const select = q(selectId);
    if (!select || select.dataset.bound) return;
    select.dataset.bound = '1';
    select.innerHTML = options.map(opt => `<option value="${opt.value}">${opt.label}</option>`).join('');
    select.addEventListener('change', () => onChange(select.value));
}

function niSyncSourceModeUi(mode, pickerId, hintId, hints = null) {
    const picker = q(pickerId);
    if (picker) picker.hidden = mode === NI_SOURCE_MODE_EXT || mode === 'ai';
    const hint = q(hintId);
    if (hint) {
        hint.textContent = hints?.[mode] ?? NI_SOURCE_HINTS[mode] ?? NI_SOURCE_HINTS[NI_SOURCE_MODE_EXT];
    }
}

const NI_STYLE_SOURCE_HINTS = {
    'ai': 'AI 根据原文段落或粘贴的范文归纳文风，生成结果会注入提示词。',
    'lore-ai': '把下方勾选的世界书条目当作范文，点「生成文风」让 AI 归纳；归纳结果会注入。',
    'preset-ai': '把下方勾选的预设条目当作范文，点「生成文风」让 AI 归纳；归纳结果会注入。',
    'direct': '直接把下方勾选的世界书 / 预设条目当作文风要求。这些条目酒馆本身已经注入，本扩展不再重复注入。',
};

function niStylePickerEntries() {
    const mode = extension_settings[EXT_NAME]?.styleSourceMode || 'ai';
    if (mode === 'lore-ai') return niLoreEntries();
    if (mode === 'preset-ai') return niPresetEntries();
    return niLoreEntries().concat(niPresetEntries());
}

function niRefreshLoreSourcePickers({ refresh = false } = {}, { reset = false } = {}) {
    const cfg = extension_settings[EXT_NAME] || {};
    if (reset) { _niLoreEntriesCache = null; _niPresetEntriesCache = null; }
    const entries = niLoreEntries({ refresh: refresh || reset });
    const worldPicker = q('#ni-world-lore-picker');
    if (worldPicker) {
        niRenderLorebookPicker(worldPicker, entries, cfg.worldLoreIds || [], ids => {
            cfg.worldLoreIds = ids;
            saveSettingsDebounced();
        });
    }
    const stylePicker = q('#ni-style-lore-picker');
    if (stylePicker) {
        const styleEntries = niStylePickerEntries();
        const savedIds = (cfg.styleLoreIds || []).filter(id => styleEntries.some(e => String(e.uid) === String(id)));
        niRenderLorebookPicker(stylePicker, styleEntries, savedIds, ids => {
            cfg.styleLoreIds = ids;
            if (cfg.styleSourceMode === 'direct') {
                S.styleGuide = niBuildLorebookText(styleEntries, ids, { header: '文风要求' });
                const resEl = q('#ni-style-result');
                if (resEl) resEl.value = S.styleGuide;
            }
            saveSettingsDebounced();
        });
    }
    const charPicker = q('#ni-char-lore-picker');
    if (charPicker) {
        niRenderLorebookPicker(charPicker, entries, cfg.charLoreIds || [], ids => {
            cfg.charLoreIds = ids;
            saveSettingsDebounced();
        });
    }
    niSyncSourceModeUi(cfg.charSourceMode, '#ni-char-lore-picker', '#ni-char-source-hint');
    niSyncSourceModeUi(cfg.worldSourceMode, '#ni-world-lore-picker', '#ni-world-source-hint');
    niSyncSourceModeUi(cfg.styleSourceMode, '#ni-style-lore-picker', '#ni-style-source-hint', NI_STYLE_SOURCE_HINTS);
}

function niBindLoreSourceControls() {
    const cfg = () => extension_settings[EXT_NAME] || (extension_settings[EXT_NAME] = {});
    niBindSourceModeSelect('#ni-char-source-mode', mode => {
        cfg().charSourceMode = mode;
        niSyncSourceModeUi(mode, '#ni-char-lore-picker', '#ni-char-source-hint');
        niRefreshLoreSourcePickers({ refresh: mode !== NI_SOURCE_MODE_EXT });
        saveSettingsDebounced();
    }, NI_CHAR_SOURCE_OPTIONS);
    niBindSourceModeSelect('#ni-world-source-mode', mode => {
        cfg().worldSourceMode = mode;
        niSyncSourceModeUi(mode, '#ni-world-lore-picker', '#ni-world-source-hint');
        niRefreshLoreSourcePickers({ refresh: mode !== NI_SOURCE_MODE_EXT });
        saveSettingsDebounced();
    });
    niBindSourceModeSelect('#ni-style-source-mode', mode => {
        cfg().styleSourceMode = mode;
        niSyncSourceModeUi(mode, '#ni-style-lore-picker', '#ni-style-source-hint', NI_STYLE_SOURCE_HINTS);
        niRefreshLoreSourcePickers({ reset: true });
        saveSettingsDebounced();
    }, NI_STYLE_SOURCE_OPTIONS);
    ['#ni-world-lore-refresh', '#ni-style-lore-refresh', '#ni-char-lore-refresh'].forEach(id => {
        const btn = q(id);
        if (btn && !btn.dataset.bound) {
            btn.dataset.bound = '1';
            btn.addEventListener('click', () => niRefreshLoreSourcePickers({ reset: true }));
        }
    });
    const saved = extension_settings[EXT_NAME] || {};
    sv('#ni-world-source-mode', niNormalizeSourceMode(saved.worldSourceMode) ?? DEFAULT_SETTINGS.worldSourceMode);
    sv('#ni-char-source-mode',  niNormalizeSourceMode(saved.charSourceMode)  ?? DEFAULT_SETTINGS.charSourceMode);
    sv('#ni-style-source-mode', niNormalizeStyleSourceMode(saved.styleSourceMode));
}

function niBuildWorldLoreText() {
    const cfg = extension_settings[EXT_NAME] || {};
    return niBuildLorebookText(niLoreEntries(), cfg.worldLoreIds || [], { header: '角色卡世界书·世界设定' });
}

function niBuildCharLoreText() {
    const cfg = extension_settings[EXT_NAME] || {};
    return niBuildLorebookText(niLoreEntries(), cfg.charLoreIds || [], { header: '角色卡世界书·角色人设' });
}

async function niSaveStageRuntimeSettings({ saveMapping = false } = {}) {
    const cfg = extension_settings[EXT_NAME] || (extension_settings[EXT_NAME] = {});
    cfg._stageStates = { ...(S.stageStates || {}) };
    saveSettingsDebounced();
    if (saveMapping && S.novelKey) {
        try {
            await niServerSaveStages(S.novelKey, S.heavyFileKey);
        } catch (e) {
            console.warn('[NI] 阶段划分独立保存失败:', e);
        }
    }
    niAutosave?.schedule();
}

function niResolveStageInjectionExecutionPlan(cfg = extension_settings[EXT_NAME] || {}) {
    const enabledStages = [];
    for (let i = 1; i <= S.stageMapN; i++) {
        if (S.stageStates[i] !== false) enabledStages.push(i);
    }
    const { rawStages, vectorInjectionDisabled } = niResolveStageInjectionPlan({
        enabledStages,
        stageVecDone: S.stageVecDone,
        settings: cfg,
    });

    let curTbNode = null;
    if (cfg.transBookMode) {
        curTbNode = niTbGetInjectionNode(niGetTbNodes());
    }
    const vectorRecallScope = niResolveVectorRecallStageScopes({
        enabledStages,
        stageVecDone: S.stageVecDone,
        currentStageIdx: curTbNode?.stageIdx,
    });
    const directStageCurrentIdx = curTbNode?.stageIdx ?? vectorRecallScope.boundaryStageIdx;
    const directStageInjectionStages = niResolveDirectStageInjectionStages({
        rawStages,
        transBookMode: !!cfg.transBookMode,
        currentStageIdx: directStageCurrentIdx,
        paused: !!S.tbPaused,
    });

    return {
        enabledStages,
        rawStages,
        vectorInjectionDisabled,
        curTbNode,
        vectorRecallScope,
        directStageCurrentIdx,
        directStageInjectionStages,
    };
}

function niBuildStageInjectionPayloadForPlan(plan, cfg = extension_settings[EXT_NAME] || {}) {
    const runtimeIndex = niBuildStageRuntimeIndex(S);
    const maxTokens = niNormalizeRawInjectionMaxTokens(
        cfg.plotInjMaxTokens,
        DEFAULT_SETTINGS.plotInjMaxTokens,
    );
    return niBuildStageInjectionPayload({
        stageIndices: plan.directStageInjectionStages,
        currentStageIdx: plan.directStageCurrentIdx,
        maxTokens,
        getDetailText: si => {
            // 穿书模式只发当前正在进行的那个节点；阶段里排在它后面的还没演到。
            const tbDetail = niBuildTransbookStageDetailText(si, plan.curTbNode);
            if (tbDetail != null) return tbDetail;

            const nodes = runtimeIndex.nodesByStage[si] || { main: [], sub: [], pivot: [] };
            const allNodes = niMergeStageNodes(nodes);
            if (!allNodes.length) return '';
            return `【第 ${si} 阶段剧情节点】\n${allNodes
                .map(plot => `· ${plot.title || '未命名节点'}：${plot.body || plot.content || ''}`)
                .join('\n')}`;
        },
        getSummaryText: si => {
            const summary = String(S.stageSummaries?.[si] || '').trim();
            return summary ? `【第 ${si} 阶段概括】\n${summary}` : '';
        },
    });
}

function niBuildStageInjectionBudgetPreview() {
    const cfg = extension_settings[EXT_NAME] || {};
    const plan = niResolveStageInjectionExecutionPlan(cfg);
    if (!plan.directStageInjectionStages.length) return null;
    return niBuildStageInjectionPayloadForPlan(plan, cfg);
}

function niUpdateStageInjectionBudgetNote(result = null, {
    visible,
} = {}) {
    const note = q('#ni-stage-inj-budget-note');
    if (!note) return;
    let displayResult = result;
    let shouldDisplay = visible;
    if (displayResult == null && shouldDisplay !== false) {
        displayResult = niBuildStageInjectionBudgetPreview();
        if (shouldDisplay == null) shouldDisplay = !!displayResult;
    }
    if (shouldDisplay == null) shouldDisplay = !!displayResult;
    note.style.display = shouldDisplay ? '' : 'none';
    if (!shouldDisplay) {
        note.classList.remove('ni-stage-budget-warning');
        return;
    }
    const cfg = extension_settings[EXT_NAME] || {};
    const maxTokens = niNormalizeRawInjectionMaxTokens(
        cfg.plotInjMaxTokens,
        DEFAULT_SETTINGS.plotInjMaxTokens,
    );
    if (!displayResult) {
        if (cfg.transBookMode) {
            note.style.display = 'none';
            note.classList.remove('ni-stage-budget-warning');
            return;
        }
        note.textContent = `未向量阶段单轮注入上限：${maxTokens.toLocaleString()} Token`;
        note.classList.remove('ni-stage-budget-warning');
        return;
    }
    const summaryCount = displayResult.summaryStages?.length || 0;
    const omittedCount = displayResult.omittedStages?.length || 0;
    const emptyCount = displayResult.emptyStages?.length || 0;
    const parts = [`本轮约 ${Number(displayResult.estimatedTokens || 0).toLocaleString()} Token`];
    if (summaryCount) parts.push(`${summaryCount} 个阶段使用概括`);
    if (omittedCount) parts.push(`${omittedCount} 个阶段因超出上限未注入`);
    if (emptyCount) parts.push(`${emptyCount} 个阶段无可用内容`);
    if (displayResult.truncated === true) parts.push('当前阶段内容已按上限截断');
    const limitSuffix = cfg.transBookMode
        ? ''
        : `（上限 ${maxTokens.toLocaleString()}）`;
    note.textContent = `${parts.join('，')}${limitSuffix}`;
    note.classList.toggle('ni-stage-budget-warning', omittedCount > 0 || displayResult.truncated === true);
}

// ── 玩法模式：把设置里的下拉、说明和提示词预览同步到界面 ─────────
function niRenderPlayModeUI() {
    const cfg = extension_settings[EXT_NAME] || {};
    const mode = niNormalizePlayMode(cfg.playMode ?? DEFAULT_SETTINGS.playMode);
    const sel = q('#ni-play-mode');
    if (sel) {
        // 每次都重建选项：模板里可能预置了占位 option，导致旧逻辑永远不填充其余模式
        const optHtml = niGetPlayModeOptions()
            .map(o => `<option value="${niEscHtml(o.id)}">${niEscHtml(o.label)}</option>`)
            .join('');
        if (sel.innerHTML !== optHtml) sel.innerHTML = optHtml;
        if (sel.value !== mode) sel.value = mode;
    }
    const meta = niGetPlayModeMeta(mode) || {};
    const hintEl = q('#ni-play-mode-hint');
    if (hintEl) hintEl.textContent = meta.hint ? '— ' + meta.hint : '';
    const descEl = q('#ni-play-mode-desc');
    if (descEl) descEl.textContent = meta.desc || '';
    const customWrap = q('#ni-play-mode-custom-wrap');
    if (customWrap) customWrap.style.display = mode === 'custom' ? '' : 'none';
    const customEl = q('#ni-play-mode-custom');
    if (customEl && customEl.value !== (cfg.playModeCustomPrompt || '')) customEl.value = cfg.playModeCustomPrompt || '';
    const promptEl = q('#ni-play-mode-prompt');
    if (promptEl) promptEl.textContent = niBuildPlayModePrompt(mode, cfg.playModeCustomPrompt);
    const preview = q('#ni-play-mode-preview');
    if (preview) preview.style.display = mode === 'off' ? 'none' : '';
}

// ── 原著还原引擎：开关同步、伏笔雷达与关系网预览 ─────────
const NI_FORESHADOW_STATUS_LABEL = {
    approaching: '临近收束',
    active: '活跃中',
    resolved: '已回收',
    future: '尚未埋设',
};

/** 预览用「最新阶段」：取所有节点里最大的阶段号，展示全书伏笔埋设/回收状态。 */
function niFidelityPreviewStage() {
    let maxStage = 0;
    ['main', 'sub', 'pivot'].forEach(type => {
        (S.plots?.[type] || []).forEach(p => {
            const v = Number(p?.stageIdx ?? NaN);
            if (Number.isFinite(v) && v > maxStage) maxStage = v;
        });
    });
    return maxStage;
}

function niRenderForeshadowList() {
    const listEl = q('#ni-foreshadow-list');
    if (!listEl) return;
    let items = [];
    try { items = niExtractForeshadows(S, niFidelityPreviewStage()); } catch (_) { items = []; }
    if (!items.length) {
        listEl.innerHTML = '<div class="ni-desc" style="margin:0">还没有可追踪的伏笔。清洗时在节点 branch_links 里用【伏笔】xxx 标记，就会出现在这里。</div>';
        return;
    }
    const rows = items.slice(0, 12).map(it => {
        const label = NI_FORESHADOW_STATUS_LABEL[it.status] || it.status;
        const title = it.plantedTitle ? ` · ${niEscHtml(String(it.plantedTitle).slice(0, 24))}` : '';
        return `<div class="ni-fs-item is-${niEscAttr(it.status)}">`
            + `<span class="ni-fs-name">${niEscHtml(it.name)}</span>`
            + `<span class="ni-fs-status">第 ${it.plantedStage} 阶段埋设${title} · ${label}</span>`
            + `</div>`;
    }).join('');
    const more = items.length > 12
        ? `<div class="ni-desc" style="margin:6px 0 0">…其余 ${items.length - 12} 条略</div>`
        : '';
    listEl.innerHTML = rows + more;
}

function niRenderRelGraphPreview() {
    const pre = q('#ni-relgraph-preview');
    if (!pre) return;
    const cfg = extension_settings[EXT_NAME] || {};
    let text = '';
    try {
        text = niBuildGlobalRelationGraphText(S, niFidelityPreviewStage(), {
            maxEdges: 18,
            prequelPack: niGetCurrentPrequelPack(cfg),
            customText: String(cfg.relGraphCustom || ''),
        });
    } catch (_) { text = ''; }
    pre.textContent = text || '（暂无可汇总的关系：等清洗出角色「关系」字段，或在上方手写补充条目）';
}

function niRefreshFidelityUI() {
    niRenderForeshadowList();
    niRenderRelGraphPreview();
}

function niSyncFidelityUI() {
    const cfg = extension_settings[EXT_NAME] || {};
    const pairs = [
        ['#ni-fidelity-chk', '#ni-fidelity-state', cfg.fidelityEnabled ?? DEFAULT_SETTINGS.fidelityEnabled],
        ['#ni-fid-foreshadow-chk', '#ni-fid-foreshadow-state', cfg.fidForeshadowEnabled ?? DEFAULT_SETTINGS.fidForeshadowEnabled],
        ['#ni-fid-voice-chk', '#ni-fid-voice-state', cfg.fidVoiceEnabled ?? DEFAULT_SETTINGS.fidVoiceEnabled],
        ['#ni-fid-relgraph-chk', '#ni-fid-relgraph-state', cfg.fidRelGraphEnabled ?? DEFAULT_SETTINGS.fidRelGraphEnabled],
        ['#ni-fid-pivot-prose-chk', '#ni-fid-pivot-prose-state', cfg.fidPivotProseEnabled ?? DEFAULT_SETTINGS.fidPivotProseEnabled],
    ];
    pairs.forEach(([chkSel, txtSel, val]) => {
        const chk = q(chkSel);
        if (chk) chk.checked = !!val;
        const txt = q(txtSel);
        if (txt) txt.textContent = val ? '开' : '关';
    });
    const titleEl = q('#ni-prequel-title');
    if (titleEl && document.activeElement !== titleEl) titleEl.value = cfg.prequelTitle || '';
    const textEl = q('#ni-prequel-text');
    if (textEl && document.activeElement !== textEl) textEl.value = cfg.prequelText || '';
    const relEl = q('#ni-relgraph-custom');
    if (relEl && document.activeElement !== relEl) relEl.value = cfg.relGraphCustom || '';
    niRefreshFidelityUI();
}

// ── 对话存档：把当前对话的穿书进度 / 剧情偏差 / 用户代入存成可载入的快照 ─────────
const NI_CHAT_SAVES_MAX_PER_NOVEL = 40;

function niGetChatSavesList() {
    const cfg = extension_settings[EXT_NAME] || {};
    return Array.isArray(cfg.chatSaves) ? cfg.chatSaves : [];
}

function niWriteChatSavesList(list) {
    const cfg = extension_settings[EXT_NAME] || (extension_settings[EXT_NAME] = {});
    cfg.chatSaves = Array.isArray(list) ? list : [];
    niSaveSettings();
}

function niClonePlain(value) {
    try { return value ? JSON.parse(JSON.stringify(value)) : null; } catch (_) { return null; }
}

function niCurrentNovelKey() {
    return S.novelKey || '';
}

function niBuildChatSaveSummary(root) {
    const nodes = (typeof window.niGetTbNodes === 'function') ? (window.niGetTbNodes() || []) : [];
    const nodeDone = (root?.ni_tb?.nodeDone) || S.tbNodeDone || {};
    const done = Object.values(nodeDone).filter(Boolean).length;
    const curId = root?.ni_tb?.curNodeId || S.tbCurNodeId || '';
    const curNode = nodes.find(n => n && n.id === curId) || nodes[S.tbCurIdx] || null;
    const facts = Array.isArray(root?.ni_dev?.facts) ? root.ni_dev.facts.length : null;
    return { done, total: nodes.length, curTitle: curNode?.title || '', facts };
}

async function niCreateChatSave(rawName) {
    const ctx = getContext() || {};
    const root = ctx?.chat?.[0];
    if (!root) { alert('当前没有打开的对话，无法存档'); return; }
    const name = String(rawName || '').trim() || `存档 ${new Date().toLocaleString('zh-CN', { hour12: false })}`;
    const state = {
        niTb: niClonePlain(root.ni_tb),
        niDev: niClonePlain(root.ni_dev),
        userSub: niClonePlain((typeof chat_metadata === 'object' && chat_metadata)?.[NI_USER_SUB_CHAT_META_KEY]),
    };
    const entry = {
        id: `sv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        novelKey: niCurrentNovelKey(),
        chatId: String(ctx.chatId || getCurrentChatId?.() || ''),
        name,
        time: new Date().toISOString(),
        summary: niBuildChatSaveSummary(root),
        state,
    };
    const list = niGetChatSavesList().slice();
    list.push(entry);
    const sameNovel = list.map((s, i) => ({ s, i })).filter(x => x.s && (x.s.novelKey || '') === entry.novelKey).map(x => x.i);
    if (sameNovel.length > NI_CHAT_SAVES_MAX_PER_NOVEL) {
        const drop = new Set(sameNovel.slice(0, sameNovel.length - NI_CHAT_SAVES_MAX_PER_NOVEL));
        niWriteChatSavesList(list.filter((_, i) => !drop.has(i)));
    } else {
        niWriteChatSavesList(list);
    }
    niRenderChatSavesUI();
    globalThis.toastr?.success?.(`已存档「${name}」`);
}

async function niApplyChatSave(id) {
    const entry = niGetChatSavesList().find(s => s && s.id === id);
    if (!entry) return;
    const ctx = getContext() || {};
    const root = ctx?.chat?.[0];
    if (!root) { alert('当前没有打开的对话，无法载入'); return; }
    if (!confirm(`载入存档「${entry.name}」会覆盖当前对话的穿书进度、剧情偏差和用户代入（聊天记录本身不动）。继续？`)) return;
    const state = entry.state || {};
    if (state.niTb) root.ni_tb = niClonePlain(state.niTb); else delete root.ni_tb;
    if (state.niDev) root.ni_dev = niClonePlain(state.niDev); else delete root.ni_dev;
    if (typeof chat_metadata === 'object' && chat_metadata) {
        if (state.userSub) chat_metadata[NI_USER_SUB_CHAT_META_KEY] = niClonePlain(state.userSub);
        else delete chat_metadata[NI_USER_SUB_CHAT_META_KEY];
    }
    try { if (typeof ctx.saveChat === 'function') await ctx.saveChat(); } catch (e) { console.warn('[NI] 存档载入 saveChat 失败:', e); }
    if (typeof saveMetadataDebounced === 'function') saveMetadataDebounced();
    niTbLoadState();
    if (typeof niTbSyncPauseUI === 'function') niTbSyncPauseUI();
    niTbRenderStoryBar({ resetView: true });
    niLoadDeviationStateFromChat({ collapsed: false });
    niRenderUserSubUI();
    niRefreshUserSubDependents({ rerenderUserSub: true });
    if (typeof niInjRenderSoon === 'function') niInjRenderSoon();
    niRenderChatSavesUI();
    globalThis.toastr?.success?.(`已载入「${entry.name}」`);
}

function niDeleteChatSave(id) {
    if (!niGetChatSavesList().some(s => s && s.id === id)) return;
    if (!confirm('删除这份存档？此操作不可恢复。')) return;
    niWriteChatSavesList(niGetChatSavesList().filter(s => s && s.id !== id));
    niRenderChatSavesUI();
}

function niRenameChatSave(id) {
    const entry = niGetChatSavesList().find(s => s && s.id === id);
    if (!entry) return;
    const name = prompt('新的存档名称', entry.name);
    if (name === null) return;
    const trimmed = String(name).trim();
    if (!trimmed) return;
    entry.name = trimmed;
    niWriteChatSavesList(niGetChatSavesList());
    niRenderChatSavesUI();
}

function niRenderChatSavesUI() {
    const listEl = q('#ni-save-list');
    if (!listEl) return;
    const key = niCurrentNovelKey();
    const saves = niGetChatSavesList()
        .filter(s => s && (s.novelKey || '') === key)
        .sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')));
    const lbl = q('#ni-save-count-lbl');
    if (lbl) lbl.textContent = saves.length ? `${saves.length} 份` : '';
    if (!saves.length) {
        listEl.innerHTML = '<div class="ni-empty"><i class="ti ti-bookmark-off"></i>还没有存档；在对话里点「存一份当前进度」即可。</div>';
        return;
    }
    listEl.innerHTML = saves.map(s => {
        const sm = s.summary || {};
        const metaParts = [
            s.time ? new Date(s.time).toLocaleString('zh-CN', { hour12: false }) : '',
            sm.total ? `节点 ${sm.done || 0}/${sm.total}` : '',
            sm.curTitle ? `当前：${sm.curTitle}` : '',
            typeof sm.facts === 'number' ? `偏差 ${sm.facts} 条` : '',
            s.chatId ? `来源 ${String(s.chatId).slice(-8)}` : '',
        ].filter(Boolean);
        return `<div class="ni-save-row">
      <div class="ni-save-main">
        <div class="ni-save-name">${niEscHtml(s.name)}</div>
        <div class="ni-save-meta">${niEscHtml(metaParts.join(' · '))}</div>
      </div>
      <div class="ni-save-acts">
        <button class="ni-btn ni-btn-p ni-btn-inline ni-save-load-btn" data-save-id="${niEscAttr(s.id)}">载入</button>
        <button class="ni-btn ni-btn-inline ni-save-rename-btn" data-save-id="${niEscAttr(s.id)}">改名</button>
        <button class="ni-btn ni-btn-danger ni-btn-inline ni-save-del-btn" data-save-id="${niEscAttr(s.id)}">删除</button>
      </div>
    </div>`;
    }).join('');
}

function syncSettingsToUI() {
    const cfg = extension_settings[EXT_NAME] || {};
    sv('#ni-clean-key',    cfg.cleanKey    || '');
    sv('#ni-clean-url',    cfg.cleanUrl    || DEFAULT_SETTINGS.cleanUrl);
    sv('#ni-clean-model',  cfg.cleanModel  || DEFAULT_SETTINGS.cleanModel);
    const streamEl = q('#ni-clean-stream');
    if (streamEl) {
        streamEl.checked = cfg.cleanStream ?? DEFAULT_SETTINGS.cleanStream;
        const pill = q('#ni-stream-pill');
        if (pill) pill.textContent = streamEl.checked ? '开' : '关';
    }
    const autoResumeEl = q('#ni-clean-auto-resume');
    if (autoResumeEl) {
        autoResumeEl.checked = !!(cfg.cleanAutoResume ?? DEFAULT_SETTINGS.cleanAutoResume);
        const autoResumePill = q('#ni-clean-auto-resume-pill');
        if (autoResumePill) autoResumePill.textContent = autoResumeEl.checked ? '开' : '关';
    }
    sv('#ni-vec-key',      cfg.vecKey      || '');
    sv('#ni-vec-url',      cfg.vecUrl      || DEFAULT_SETTINGS.vecUrl);
    sv('#ni-vec-model',    cfg.vecModel    || DEFAULT_SETTINGS.vecModel);
    niRenderApiProfileSelects();
    sv('#ni-inj-depth',    cfg.injDepth    ?? DEFAULT_SETTINGS.injDepth);
    sv('#ni-vec-inj-pos',  cfg.vecInjPos   ?? DEFAULT_SETTINGS.vecInjPos);
    sv('#ni-vec-inj-role', cfg.vecInjRole  ?? DEFAULT_SETTINGS.vecInjRole);
    sv('#ni-recall-topk',  cfg.recallTopK  ?? DEFAULT_SETTINGS.recallTopK);
    sv('#ni-recall-thresh',cfg.recallThresh?? DEFAULT_SETTINGS.recallThresh);
    sv('#ni-vec-msg-tag',  cfg.vecMsgTag   ?? DEFAULT_SETTINGS.vecMsgTag);
    sv('#ni-vec-msg-count', cfg.vecMsgCount ?? DEFAULT_SETTINGS.vecMsgCount);
    sv('#ni-char-inj-pos', cfg.charInjPos  ?? DEFAULT_SETTINGS.charInjPos);
    sv('#ni-char-inj-depth',cfg.charInjDepth?? DEFAULT_SETTINGS.charInjDepth);
    sv('#ni-char-inj-role',cfg.charInjRole ?? DEFAULT_SETTINGS.charInjRole);
    sv('#ni-char-page-size', cfg.charPageSize ?? DEFAULT_SETTINGS.charPageSize);
    niSyncCharAutoSleepUI();
    sv('#ni-plot-inj-pos', cfg.plotInjPos  ?? DEFAULT_SETTINGS.plotInjPos);
    sv('#ni-plot-inj-depth',cfg.plotInjDepth?? DEFAULT_SETTINGS.plotInjDepth);
    sv('#ni-plot-inj-role',cfg.plotInjRole ?? DEFAULT_SETTINGS.plotInjRole);
    sv('#ni-plot-inj-max-tokens', cfg.plotInjMaxTokens ?? DEFAULT_SETTINGS.plotInjMaxTokens);
    sv('#ni-stage-page-size', cfg.stagePageSize ?? DEFAULT_SETTINGS.stagePageSize);
    sv('#ni-lib-page-size', cfg.novelLibraryPageSize ?? DEFAULT_SETTINGS.novelLibraryPageSize);
    niUpdateStageInjectionBudgetNote();
    sv('#ni-dev-inj-pos', cfg.devInjPos  ?? DEFAULT_SETTINGS.devInjPos);
    sv('#ni-dev-inj-depth',cfg.devInjDepth?? DEFAULT_SETTINGS.devInjDepth);
    sv('#ni-dev-inj-role',cfg.devInjRole ?? DEFAULT_SETTINGS.devInjRole);
    sv('#ni-dev-inj-max-tokens', niNormalizeRawInjectionMaxTokens(cfg.devInjMaxTokens ?? DEFAULT_SETTINGS.devInjMaxTokens, DEFAULT_SETTINGS.devInjMaxTokens));
    sv('#ni-dev-auto-every', niBoundIntValue(cfg.devAutoUpdateEvery, DEFAULT_SETTINGS.devAutoUpdateEvery, 1, 9999));
    sv('#ni-dev-manual-msg-count', cfg.devManualMsgCount ?? DEFAULT_SETTINGS.devManualMsgCount);
    const devAutoEl = q('#ni-dev-auto-enabled');
    if (devAutoEl) devAutoEl.checked = !!(cfg.devAutoUpdateEnabled ?? DEFAULT_SETTINGS.devAutoUpdateEnabled);
    const devAiOnlyEl = q('#ni-dev-ai-only');
    if (devAiOnlyEl) devAiOnlyEl.checked = !!(cfg.devAnalyzeAiOnly ?? DEFAULT_SETTINGS.devAnalyzeAiOnly);
    niSyncDevAiOnlySwitch();
    niSyncDevAutoUI();
    niRenderPlayModeUI();
    niRenderChatSavesUI();
    niSyncFidelityUI();
    sv('#ni-global-head-inj-pos', cfg.globalHeadInjPos ?? DEFAULT_SETTINGS.globalHeadInjPos);
    sv('#ni-global-head-inj-depth', cfg.globalHeadInjDepth ?? DEFAULT_SETTINGS.globalHeadInjDepth);
    sv('#ni-global-head-inj-role', cfg.globalHeadInjRole ?? DEFAULT_SETTINGS.globalHeadInjRole);
    sv('#ni-global-tail-inj-pos', cfg.globalTailInjPos ?? DEFAULT_SETTINGS.globalTailInjPos);
    sv('#ni-global-tail-inj-depth', cfg.globalTailInjDepth ?? DEFAULT_SETTINGS.globalTailInjDepth);
    sv('#ni-global-tail-inj-role', cfg.globalTailInjRole ?? DEFAULT_SETTINGS.globalTailInjRole);
    sv('#ni-world-inj-pos',  cfg.worldInjPos   ?? DEFAULT_SETTINGS.worldInjPos);
    sv('#ni-world-inj-depth',cfg.worldInjDepth ?? DEFAULT_SETTINGS.worldInjDepth);
    sv('#ni-world-inj-role', cfg.worldInjRole  ?? DEFAULT_SETTINGS.worldInjRole);
    sv('#ni-world-source-mode', niNormalizeSourceMode(cfg.worldSourceMode) ?? DEFAULT_SETTINGS.worldSourceMode);
    cfg.styleSourceMode = niNormalizeStyleSourceMode(cfg.styleSourceMode);
    sv('#ni-char-source-mode',  cfg.charSourceMode  ?? DEFAULT_SETTINGS.charSourceMode);
    niRefreshLoreSourcePickers();
    // 文风设置
    sv('#ni-style-inj-pos2',  cfg.styleInjPos   ?? DEFAULT_SETTINGS.styleInjPos);
    sv('#ni-style-inj-depth2',cfg.styleInjDepth ?? DEFAULT_SETTINGS.styleInjDepth);
    sv('#ni-style-inj-role2', cfg.styleInjRole  ?? DEFAULT_SETTINGS.styleInjRole);
    sv('#ni-style-source-mode', cfg.styleSourceMode ?? DEFAULT_SETTINGS.styleSourceMode);
    sv('#ni-style-sample-len',cfg.styleSampleLen ?? DEFAULT_SETTINGS.styleSampleLen);
    sv('#ni-style-mode',      cfg.styleMode      ?? DEFAULT_SETTINGS.styleMode);
    const stylePtEl = q('#ni-style-pt-content');
    if (stylePtEl) stylePtEl.value = cfg.stylePrompt || STYLE_PROMPT;
    const devPtEl = q('#ni-dev-pt-content');
    if (devPtEl) devPtEl.value = cfg.devPrompt || DEFAULT_SETTINGS.devPrompt;
    niSyncDeviationResultUI({ collapsed: true });
    // Bug修复②③：始终刷新文风结果 UI，有内容则显示，无内容则隐藏
    {
        const resEl = q('#ni-style-result');
        if (resEl) resEl.value = S.styleGuide || '';
        const wrap = q('#ni-style-result-wrap');
        if (wrap) wrap.style.display = S.styleGuide ? 'block' : 'none';
    }
    niStyleSyncMode();
    niRenderUserSubUI();
    sv('#ni-chunk-kb',     cfg.chunkKb     ?? DEFAULT_SETTINGS.chunkKb);
    sv('#ni-api-timeout',  cfg.apiTimeoutMin ?? DEFAULT_SETTINGS.apiTimeoutMin);
    sv('#ni-rate-limit',   cfg.apiRateLimit  ?? DEFAULT_SETTINGS.apiRateLimit);
    sv('#ni-api-concurrency', cfg.apiConcurrency ?? DEFAULT_SETTINGS.apiConcurrency);
    sv('#ni-vec-rate-limit', cfg.vecRateLimit ?? DEFAULT_SETTINGS.vecRateLimit);
    sv('#ni-vec-concurrency', cfg.vecConcurrency ?? DEFAULT_SETTINGS.vecConcurrency);
    sv('#ni-vec-batch-size', cfg.vecBatchSize ?? DEFAULT_SETTINGS.vecBatchSize);
    niSyncThemeUI();
    niApplyCurrentTheme();
    const ptEl = q('#ni-pt-content');
    if (ptEl) ptEl.value = extension_settings[EXT_NAME]?.customPrompt || CLEAN_PROMPT;
    const globalPtEl = q('#ni-global-pt-content');
    if (globalPtEl) globalPtEl.value = cfg.globalPrompt ?? GLOBAL_PROMPT;
    const globalTailPtEl = q('#ni-global-tail-pt-content');
    if (globalTailPtEl) globalTailPtEl.value = cfg.globalTailPrompt ?? GLOBAL_TAIL_PROMPT;
    niSyncGlobalPromptSourceUI(cfg);
    niCleanRequestView.initialize();
    niCleanRequestView.invalidatePreview();
    // 修复：初始化时同步渲染小说库，不依赖导航按钮点击
    niRenderNovelLibrary();
    // 同步穿书模式状态文字
    const _tbChk = q('#ni-tb-chk');
    const _tbStateTxt = q('#ni-tb-state');
    if (_tbChk && _tbStateTxt) {
        _tbChk.checked = !!cfg.transBookMode;
        _tbStateTxt.textContent = _tbChk.checked ? '开' : '关';
    }
}

// ============================================================
// DOM 工具
// ============================================================
const q  = sel => document.querySelector(sel);
const qa = sel => document.querySelectorAll(sel);
const sv = (sel, val) => { const el = q(sel); if (el) el.value = val; };
let _niTopbarIconToggleBound = false;
const niCfgInt = (sel, fallback) => {
    const n = parseInt(q(sel)?.value, 10);
    return Number.isFinite(n) ? n : fallback;
};
const niBoundIntValue = (value, fallback, min = 0, max = 9999) => {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n)) return fallback;
    if (n < min) return fallback;
    return Math.min(max, n);
};
const niCfgBoundInt = (sel, fallback, min = 0, max = 9999) => {
    return niBoundIntValue(q(sel)?.value, fallback, min, max);
};

function niTopbarIconVisible() {
    const cfg = extension_settings[EXT_NAME] || {};
    return (cfg.topbarIconVisible ?? DEFAULT_SETTINGS.topbarIconVisible) !== false;
}

function niCloseTopbarDrawer() {
    const icon = $('#ni_drawer_icon');
    const content = $('#ni_drawer_content');
    if (icon.length) icon.removeClass('openIcon').addClass('closedIcon');
    if (content.length) {
        content.removeClass('openDrawer').addClass('closedDrawer')
            .attr('data-slide-toggle', 'hidden')
            .css('display', 'none');
    }
}

function niSyncExtensionsMenuTopbarToggle() {
    const enabled = niTopbarIconVisible();
    const item = q('#ni-toggle-topbar-icon');
    const icon = q('#ni-toggle-topbar-icon .extensionsMenuExtensionButton');
    const state = q('#ni-toggle-topbar-icon-state');
    if (item) {
        item.classList.toggle('ni-topbar-icon-off', !enabled);
        item.setAttribute('aria-pressed', enabled ? 'true' : 'false');
        item.title = enabled ? '隐藏顶栏图标' : '显示顶栏图标';
    }
    if (icon) icon.className = `fa-fw fa-solid ${enabled ? 'fa-book-open' : 'fa-book'} extensionsMenuExtensionButton`;
    if (state) state.textContent = enabled ? '开' : '关';
}

function niSyncTopbarIconVisibility() {
    const enabled = niTopbarIconVisible();
    const drawer = q('#ni_drawer');
    if (drawer) {
        if (!enabled) {
            niCloseTopbarDrawer();
        } else {
            q('#ni_drawer_content')?.style.removeProperty('display');
        }
        drawer.style.display = enabled ? '' : 'none';
    }
    niSyncExtensionsMenuTopbarToggle();
}

function niEnsureExtensionsMenuTopbarToggle() {
    const menu = q('#extensionsMenu');
    if (!menu) return false;
    let container = q('#ni_topbar_icon_wand_container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'ni_topbar_icon_wand_container';
        container.className = 'extension_container interactable';
        container.tabIndex = 0;
        container.innerHTML = `
<div id="ni-toggle-topbar-icon" class="list-group-item flex-container flexGap5 interactable" title="隐藏顶栏图标" tabindex="0" role="button" aria-pressed="true">
    <div class="fa-fw fa-solid fa-book-open extensionsMenuExtensionButton" aria-hidden="true"></div>
    <span>顶栏图标</span>
    <span id="ni-toggle-topbar-icon-state" class="ni-ext-menu-state">开</span>
</div>`;
        const quickCss = q('#quick-css-ext-button');
        if (quickCss?.parentElement === menu) {
            menu.insertBefore(container, quickCss);
        } else {
            menu.appendChild(container);
        }
    }
    niSyncExtensionsMenuTopbarToggle();
    return true;
}

function niSetTopbarIconVisible(visible) {
    const cfg = extension_settings[EXT_NAME] || {};
    extension_settings[EXT_NAME] = cfg;
    cfg.topbarIconVisible = visible !== false;
    niSyncTopbarIconVisibility();
    saveSettingsDebounced();
}

function niBindTopbarIconToggleHandlers() {
    if (_niTopbarIconToggleBound) return;
    _niTopbarIconToggleBound = true;
    $(document)
        .on('click.niTopbarIconToggle', '#ni-toggle-topbar-icon', function(e) {
            e.preventDefault();
            e.stopPropagation();
            niSetTopbarIconVisible(!niTopbarIconVisible());
        })
        .on('keydown.niTopbarIconToggle', '#ni-toggle-topbar-icon', function(e) {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            e.stopPropagation();
            niSetTopbarIconVisible(!niTopbarIconVisible());
        })
        .on('click.niTopbarIconToggle', '#extensionsMenuButton', function() {
            setTimeout(niEnsureExtensionsMenuTopbarToggle, 0);
            setTimeout(niEnsureExtensionsMenuTopbarToggle, 120);
        });
}

// 「只读 AI 回复」开关：轨道颜色跟随勾选状态（原生勾选框已隐藏，轨道是唯一的状态显示）
function niSyncDevAiOnlySwitch() {
    const chk = q('#ni-dev-ai-only');
    const sw = chk?.closest('.ni-switch-row');
    if (sw) sw.classList.toggle('ni-switch-off', !chk.checked);
}

function niSyncDevAutoUI({ syncNote = false } = {}) {
    const input = q('#ni-dev-auto-every');
    const row = input?.closest('.ni-dev-auto-row');
    const enabled = !!q('#ni-dev-auto-enabled')?.checked;
    if (input) input.disabled = false;
    if (row) row.hidden = false;
    const sw = q('.ni-dev-auto-check');
    if (sw) {
        sw.classList.toggle('ni-switch-off', !enabled);
        const txt = sw.querySelector('.ni-switch-txt');
        if (txt) txt.textContent = enabled ? '开' : '关';
    }
    // 开启「只读 AI 回复」后，自动更新的间隔按 AI 回复数计
    const unitEl = q('#ni-dev-auto-unit');
    if (unitEl) unitEl.textContent = (extension_settings[EXT_NAME]?.devAnalyzeAiOnly === true) ? '条 AI 回复' : '层';    const noteEl = q('#ni-dev-note');
    if (!noteEl) return;
    if (syncNote) {
        noteEl.textContent = enabled
            ? '自动更新已开启，达到间隔层数后会自动运行。'
            : '自动更新已关闭，间隔层数可调整但不会自动运行。';
        return;
    }
    if (!enabled && /自动更新已开启|正在检查是否需要补跑偏差分析/.test(noteEl.textContent || '')) {
        noteEl.textContent = '自动更新已关闭，间隔层数可调整但不会自动运行。';
    }
}

// ============================================================
// 页面切换
// ============================================================
function niSwitchPage(name, btn) {
    qa('.ni-page').forEach(p => p.classList.remove('on'));
    q(`#ni-pg-${name}`)?.classList.add('on');
    qa('.ni-nav-btn').forEach(b => b.classList.remove('on'));
    btn?.classList.add('on');
    q('#ni-scroll')?.scrollTo(0, 0);
}
window.niSwitchPage = niSwitchPage;
window.niSaveSettings = niSaveSettings;

// ============================================================
// Tab 切换
// ============================================================
function niSwitchTab(name, btn) {
    const tab = ['timeline', 'main', 'sub', 'pivot'].includes(name) ? name : 'timeline';
    niSetCurrentPlotTab(tab);
    // Only switch tabs within the plot tab row
    const plotTabRow = q('#ni-pg-plot .ni-plot-tab-row');
    if (plotTabRow) {
        plotTabRow.querySelectorAll('.ni-tab[data-tab]').forEach(b => b.classList.remove('on'));
        (btn || plotTabRow.querySelector(`.ni-tab[data-tab="${tab}"]`))?.classList.add('on');
    }
    q('#ni-pg-plot')?.querySelectorAll('.ni-tp').forEach(p => p.classList.remove('on'));
    q(`#ni-tp-${tab}`)?.classList.add('on');
    niSyncPlotActionButtons(true);
}
window.niSwitchTab = niSwitchTab;

// ============================================================
// Panel & Prompt 展开
// ============================================================
function niTogglePanel(id, btnId) {
    const p = q(`#${id}`);
    const b = q(`#${btnId}`);
    b?.classList.toggle('active', p?.classList.toggle('on'));
}
window.niTogglePanel = niTogglePanel;

function niToggleDevCfgPanel() {
    const panel = q('#ni-dev-cfg-panel');
    const btn = q('#ni-dev-cfg-btn');
    if (!panel) return;
    const open = panel.hidden || !panel.classList.contains('on');
    panel.hidden = !open;
    panel.style.display = open ? 'grid' : 'none';
    panel.classList.toggle('on', open);
    btn?.classList.toggle('active', open);
}

function niTogglePrompt() {
    const pb = q('#ni-pb');
    const btn = q('#ni-prompt-btn');
    btn?.classList.toggle('active', pb?.classList.toggle('on'));
}
window.niTogglePrompt = niTogglePrompt;

// ============================================================
// 全局提示词面板
// ============================================================
function niToggleGlobalPrompt() {
    const pb  = q('#ni-global-pb');
    const btn = q('#ni-global-prompt-btn');
    const isOn = pb?.classList.toggle('on');
    btn?.classList.toggle('active', isOn);
    if (isOn) {
        const el = q('#ni-global-pt-content');
        if (el) el.value = extension_settings[EXT_NAME]?.globalPrompt ?? GLOBAL_PROMPT;
        const tailEl = q('#ni-global-tail-pt-content');
        if (tailEl) tailEl.value = extension_settings[EXT_NAME]?.globalTailPrompt ?? GLOBAL_TAIL_PROMPT;
        niSyncGlobalPromptSourceUI(extension_settings[EXT_NAME] || {});
    }
}
window.niToggleGlobalPrompt = niToggleGlobalPrompt;

// ============================================================
// 演绎提示词面板
// ============================================================

// 将当前启用状态同步到 #depth_prompt_prompt
function niSyncRoleplayToDepth() {
    const ta = document.querySelector('#depth_prompt_prompt');
    if (!ta) return;
    const cfg = extension_settings[EXT_NAME] || {};
    const enabled = cfg.pluginEnabled !== false && cfg.roleplayEnabled !== false;
    const promptText = cfg.roleplayPrompt || ROLEPLAY_PROMPT;
    const nextText = enabled ? niApplyUserSubstitution(promptText) : '';

    // 对这个文本框派发 input 会让酒馆保存整张角色表单。表单没有绑定当前选中的角色时
    // （刚删除角色、群聊或欢迎页、切换角色的加载间隙、新建角色）不能触发，
    // 否则表单里的旧卡会被写回磁盘。
    const ctx = getContext() || {};
    const form = ta.form || q('#form_create');
    const shouldSync = niShouldSyncRoleplayDepth({
        characterId: ctx.characterId,
        characters: ctx.characters,
        formAction: form?.getAttribute('actiontype') || '',
        formAvatar: q('#avatar_url_pole')?.value ?? null,
        currentText: ta.value,
        nextText,
    });
    if (!shouldSync) return;

    ta.value = nextText;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
}

function niToggleStagePrompt() {
    const pb  = q('#ni-stage-pb');
    const btn = q('#ni-stage-prompt-btn');
    const isOn = pb?.classList.toggle('on');
    btn?.classList.toggle('active', isOn);
    if (isOn) {
        const cfg = extension_settings[EXT_NAME] || {};
        // 填入已保存的提示词
        const el = q('#ni-stage-pt-content');
        if (el) el.value = cfg.roleplayPrompt || ROLEPLAY_PROMPT;
        // 恢复开关状态
        const cb = q('#ni-stage-pt-enabled');
        if (cb) cb.checked = cfg.roleplayEnabled !== false;
    }
}
window.niToggleStagePrompt = niToggleStagePrompt;

// 并发信号量 — 限制同时进行的 API 请求数，防止触发并发限制
// ============================================================
const ApiSemaphore = new DynamicSemaphore(() =>
    concurrencyLimit(extension_settings[EXT_NAME]?.apiConcurrency, DEFAULT_SETTINGS.apiConcurrency)
);

const VecSemaphore = new DynamicSemaphore(() =>
    concurrencyLimit(extension_settings[EXT_NAME]?.vecConcurrency, DEFAULT_SETTINGS.vecConcurrency)
);

function niUseTavernGlobalPreset(cfg = extension_settings[EXT_NAME] || {}) {
    return niNormalizeGlobalPromptSource(cfg.globalPromptSource) === 'tavern';
}

function niSyncGlobalPromptSourceUI(cfg = extension_settings[EXT_NAME] || {}) {
    const source = niNormalizeGlobalPromptSource(cfg.globalPromptSource);
    const tavernEl = q('#ni-global-source-tavern');
    const builtinEl = q('#ni-global-source-builtin');
    const noneEl = q('#ni-global-source-none');
    if (tavernEl) tavernEl.checked = source === 'tavern';
    if (builtinEl) builtinEl.checked = source === 'builtin';
    if (noneEl) noneEl.checked = source === 'none';
    const builtinBox = q('#ni-global-builtin-box');
    if (builtinBox) builtinBox.style.display = source === 'builtin' ? 'block' : 'none';
    const tavernBox = q('#ni-global-tavern-box');
    if (tavernBox) tavernBox.style.display = source === 'tavern' ? 'block' : 'none';
    const select = q('#ni-global-preset-name');
    if (!select) return;
    const names = niGetTavernPresetNames();
    const selected = typeof cfg.globalPromptPresetName === 'string' ? cfg.globalPromptPresetName : '';
    const missing = selected && !names.includes(selected);
    select.innerHTML = '<option value="">跟随前台当前预设</option>'
        + names.map(name => `<option value="${niEscAttr(name)}">${niEscHtml(name)}</option>`).join('')
        + (missing ? `<option value="${niEscAttr(selected)}" disabled>${niEscHtml(selected)}（已不存在）</option>` : '');
    select.value = selected;
    const hint = q('#ni-global-preset-hint');
    if (hint) hint.textContent = missing
        ? '所选预设已不存在，请重新选择；插件不会自动改用其他预设。'
        : selected
            ? '使用此预设已保存的提示词，前台切换预设不影响插件。接口和模型仍使用插件配置。'
            : '随前台当前预设变化；选择具体预设可固定插件使用的预设，不影响前台 RP。';
}

const {
    niBuildTavernPresetMessages,
    niBuildTavernCleanMessages,
    niGetTavernPresetNames,
} = createTavernPresetMessageTools({
    getSettings: () => extension_settings[EXT_NAME] || {},
    getPresetManager: () => getPresetManager('openai'),
    getPromptManager: () => promptManager,
    getGlobalVariables: () => extension_settings?.variables?.global || {},
    substituteParams,
    taskSwitchPrompt: TAVERN_TASK_SWITCH_PROMPT,
    finalOverridePrompt: TAVERN_TASK_FINAL_OVERRIDE_PROMPT,
});
const {
    niExtractChatCompletionText,
    niHasLengthFinishReason,
    niReadChatCompletionStream,
} = createChatCompletionResponseTools({ extractMessageFromData });
const {
    niApplyGlobalPromptsToMessages,
    niInsertIntoEventChat,
} = createGlobalPromptTools({
    getSettings: () => extension_settings[EXT_NAME] || {},
    defaultSettings: DEFAULT_SETTINGS,
    globalPrompt: GLOBAL_PROMPT,
    globalTailPrompt: GLOBAL_TAIL_PROMPT,
});

// ============================================================
// API 调用 — 清洗
// ============================================================
const {
    callApiSeq,
    callCleanApi,
    niGenerateWithTavernMainPreset,
} = createNovelApiClient({
    getSettings: () => extension_settings[EXT_NAME],
    acquireApiRateSlot: niAcquireApiRateSlot,
    useTavernGlobalPreset: niUseTavernGlobalPreset,
    runWithSemaphore,
    apiSemaphore: ApiSemaphore,
    buildTavernPresetMessages: niBuildTavernPresetMessages,
    applyGlobalPromptsToMessages: niApplyGlobalPromptsToMessages,
    readChatCompletionStream: niReadChatCompletionStream,
    hasLengthFinishReason: niHasLengthFinishReason,
    extractChatCompletionText: niExtractChatCompletionText,
    cleanUpMessage,
    getRequestHeaders,
    getCurrentAbortController: () => S._currentAbortController,
    setCurrentAbortController: controller => { S._currentAbortController = controller; },
    fetch,
});

const niCleanRequests = createCleanRequestTools({
    getSettings: () => extension_settings[EXT_NAME] || {},
    defaultSettings: DEFAULT_SETTINGS,
    boundaryPrompt: CLEAN_SOURCE_BOUNDARY_PROMPT,
    executionPrompt: CLEAN_EXECUTION_PROMPT,
    buildTavernCleanMessages: niBuildTavernCleanMessages,
    applyGlobalPromptsToMessages: niApplyGlobalPromptsToMessages,
    sendPreparedRequest: callCleanApi,
});
const niCleanRequestView = createCleanRequestView({
    q, escapeHtml: niEscHtml, requests: niCleanRequests,
    getTask: i => niBuildCleanTask(i),
    getNovelKey: () => S.novelKey || '',
});

const { niRequestEmbeddings, embedText } = createEmbeddingClient({
    getSettings: () => extension_settings[EXT_NAME],
    acquireRateSlot: () => _vecQueue.acquire(),
    runWithSemaphore,
    semaphore: VecSemaphore,
    defaultSettings: DEFAULT_SETTINGS,
});

let niVectorDiagnosticNovelKey = '';
let niStoredVectorDiagnosticRows = [];
let niStoredVectorCompatibility = null;
let niQueryVectorCompatibility = null;

function niRenderVectorCompatibilityHint() {
    const hintEl = q('#ni-vec-hint-inline');
    if (!hintEl) return;
    const presentation = getVectorCompatibilityHint({
        stored: niStoredVectorCompatibility,
        query: niQueryVectorCompatibility,
    });
    const iconEl = q('#ni-vec-hint-icon');
    const textEl = q('#ni-vec-hint-text');
    if (iconEl) iconEl.className = `ti ${presentation.icon}`;
    if (textEl) textEl.textContent = presentation.text;
    hintEl.title = presentation.title || presentation.text;
    hintEl.classList.toggle('ni-vec-hint-warning', presentation.level === 'warning');

    // 异常提示优先于已结束的进度文字；正在向量化时仍保留实时进度。
    if (presentation.level === 'warning' && !S._vecRunning) {
        const titleProgress = q('#ni-vp-title-prog');
        const vectorCard = q('#ni-vp-card');
        if (titleProgress) titleProgress.style.display = 'none';
        if (vectorCard) vectorCard.classList.remove('ni-has-prog');
    }
}

let niInvalidateVectorRecallCache = () => {};

async function niHandleVectorRowsChanged(rows = [], { novelKey = S.novelKey } = {}) {
    const activeNovelKey = String(S.novelKey || '');
    const inspectedNovelKey = String(novelKey || '');
    if (inspectedNovelKey !== activeNovelKey) return;
    niInvalidateVectorRecallCache();

    const rowList = (rows || []).filter(Boolean);
    const fingerprints = await niSafeVectorFingerprints(rowList.map(row => row.fingerprint || ''));
    if (String(S.novelKey || '') !== activeNovelKey) return;

    niVectorDiagnosticNovelKey = activeNovelKey;
    niStoredVectorDiagnosticRows = rowList.map((row, index) => ({
        stageIdx: Number(row?.stageIdx) || 0,
        dimension: Number(row?.vector?.length) || 0,
        fingerprint: fingerprints[index] || '',
    }));
    niQueryVectorCompatibility = null;

    const currentFingerprint = activeNovelKey
        ? await niSafeVectorFingerprint(getVectorFingerprint())
        : '';
    if (String(S.novelKey || '') !== activeNovelKey) return;
    niStoredVectorCompatibility = summarizeVectorCompatibility(niStoredVectorDiagnosticRows, {
        currentFingerprint,
    });
    S.stageVecSourceMismatch = findVectorStageSourceMismatches(
        niStoredVectorDiagnosticRows,
        currentFingerprint,
    );
    niRenderVectorCompatibilityHint();
    niRenderVecStageSelector();
}

async function niRefreshCurrentVectorSourceHint() {
    const activeNovelKey = String(S.novelKey || '');
    if (niVectorDiagnosticNovelKey !== activeNovelKey) {
        const rows = activeNovelKey ? await dbLoadByNovel() : [];
        await niHandleVectorRowsChanged(rows, { novelKey: activeNovelKey });
        return;
    }

    niQueryVectorCompatibility = null;
    const currentFingerprint = activeNovelKey
        ? await niSafeVectorFingerprint(getVectorFingerprint())
        : '';
    if (String(S.novelKey || '') !== activeNovelKey) return;
    niStoredVectorCompatibility = summarizeVectorCompatibility(niStoredVectorDiagnosticRows, {
        currentFingerprint,
    });
    S.stageVecSourceMismatch = findVectorStageSourceMismatches(
        niStoredVectorDiagnosticRows,
        currentFingerprint,
    );
    niRenderVectorCompatibilityHint();
    niRenderVecStageSelector();
}

function niHandleVectorQueryCompared(rows = [], queryDimensions = 0, { novelKey = S.novelKey } = {}) {
    if (String(novelKey || '') !== String(S.novelKey || '')) return;
    niQueryVectorCompatibility = summarizeVectorCompatibility(
        (rows || []).map(row => ({ dimension: Number(row?.vector?.length) || 0 })),
        { queryDimensions },
    );
    niRenderVectorCompatibilityHint();
}

const {
    getVectorFingerprint,
    dbOpen,
    dbSaveChunk,
    dbLoadByNovel,
    dbClearNovel,
    dbCloneNovelKey,
    persistVecState,
    niReconcileVecStateFromDb,
    niVectorConcurrencyLimit,
    niRunVectorItems,
    niStartVec,
    niVecFillMissing,
    niRenderVecStageSelector,
    niToggleStagePanel,
} = createVectorController({
    state: S,
    getSettings: () => extension_settings[EXT_NAME] || {},
    defaultSettings: DEFAULT_SETTINGS,
    indexedDB,
    dbName: DB_NAME,
    dbVersion: DB_VERSION,
    dbStore: DB_STORE,
    persistSettingsDebounced: saveSettingsDebounced,
    q,
    qa,
    alert,
    confirm,
    canUseDerivedModules,
    hasLoadedChunks: (...args) => niHasLoadedChunks(...args),
    ensureChunksLoaded: (...args) => niEnsureChunksLoaded(...args),
    serverLoadHeavy: (...args) => niServerLoadHeavy(...args),
    concurrencyLimit,
    setBtn: (...args) => setBtn(...args),
    niRequestEmbeddings: (...args) => niRequestEmbeddings(...args),
    buildStages: (...args) => buildStages(...args),
    saveSettings: niSaveSettings,
    escapeHtml: niEscHtml,
    togglePanel: niTogglePanel,
    onVectorRowsChanged: niHandleVectorRowsChanged,
});

const {
    niApplyManualPlotOrderForType,
    niMovePlotByDisplayPosition,
    niSyncPlotActionButtons,
    renderPlots,
    renderTimeline,
    renderPlotList,
    niTogglePlot,
    niBindPlotDrag,
    niJumpToStage,
    niRepairBranchLinks,
    niPlotStageNumber,
    niGetPrimaryPlotEntries,
    niGetSubParentPlotEntries,
    niPickNearestStageFromPlots,
    niGetSingleChunkStage,
    niResolveSubPlotStageIdx,
    niSyncSubPlotStageAssignments,
    niFindMainParentForSubTitle,
    niRefreshPlotParentField,
    niSetSubParentLink,
    niRefreshPivotAfterMainField,
    niTogglePivotMainPicker,
    niClosePivotMainPicker,
    niFilterPivotMainPicker,
    niSelectPivotMain,
    niRefreshPlotInsertField,
    niOpenPlotModal,
    niClosePlotModal,
    niSavePlotModal,
    niTogglePlotDel,
    niTogglePlotEdit,
    niConfirmPlotDel,
    niRenderAiFields,
    niCharRawEyeButton,
    renderCharacters,
    niEditChar,
    niRenderRawDetail,
    niSaveChar,
    niSwitchCharTab,
    niSetCharPageSize,
    niSetCharPage,
    niChangeCharPage,
    niRefreshCharStageSel,
    niCalcStageOnCount,
    niRenderStageDrawer,
    niUpdateStageDrawerNote,
    niSyncEmptyToggleBtn,
    getCharFirstStage,
    niStageListFromValue,
    niGetFirstStageForChunkIdx,
    niCharAutoSleepEnabled,
    niSyncCharAutoSleepUI,
    niClearCharAutoSleep,
    niIsUserSubProtectedChar,
    niCanUseAliasTextForPresence,
    niCharPresenceTerms,
    niNormalizePresenceText,
    niPresenceHasTerm,
    niCharNameMatchesTerm,
    niGetStageChunkIdxSet,
    niStageMetaMentionsChar,
    niBuildStageTextForCharAutoSleep,
    niRunCharAutoSleepForStage,
    niCharAiProfileKey,
    niGetCharAiChatState,
    niSaveCharAiChatState,
    niGetCharAiProfile,
    niSetCharAiProfile,
    niGetCharAiShowEnabled,
    niSetCharAiShowEnabled,
    niToggleCharsByStage,
    niToggleAllStageChars,
    niToggleCharDel,
    niConfirmCharDel,
    buildStages,
    niCharAiSkipError,
    niIsCharAiSkipError,
    niIsAbortError,
    niAbortableDelay,
    niCharAiTextHasTarget,
    niCanUseCharAiEvidenceTerm,
    niBuildCharAiBaseProfile,
    niBuildCharAiProfileContext,
    niBuildCharAiProfilePrompt,
    niParseCharAiProfile,
    niGenerateCharAiProfileWithRetry,
    niApplyCharAiProfile,
    niGenCharsManual,
    niGenOneCharManual,
    niGenStagesManual,
    getNodesForStage,
    buildNodePills,
    niSetAllStagesEnabled,
    niToggleStage,
    niSetStagePageSize,
    niSetStagePage,
    niChangeStagePage,
    niLoadStagePageFromChat,
    niToggleStageBody,
    niCancelStageEdit,
    niSaveStage,
    updateStageLbl,
    niGoPlot,
    niOpenStagePanel,
    niCloseStagePanel,
    niAddStageSlot,
    niRemoveStageSlot,
    niToggleChunkInSlot,
    niRenderStageSlots,
    niRenderUnassigned,
    niSlotRename,
    niSlotColor,
    niUpdateSpHint,
    niAutoStageByPivot,
    niConfirmStageMap,
    niSetCurrentPlotTab,
    niGetCurrentPlotTab,
    niSetPlotPageForPosition,
    niGetPlotPage,
    niLoadPlotPagesFromChat,
    niIsPlotInteractionModeActive,
    niTogglePlotDeleteSelection,
    niGetCurrentCharTab,
    niToggleCharDeleteSelection,
    niToggleShowEmptyStages,
    niGetShowEmptyStages,
} = createStoryController({
    state: S,
    query: q,
    queryAll: qa,
    document,
    globalWindow: window,
    logger: console,
    alert: message => alert(message),
    confirm: message => confirm(message),
    prompt: (...args) => prompt(...args),
    toastr: globalThis.toastr,
    extensionSettings: extension_settings,
    extensionName: EXT_NAME,
    defaultSettings: DEFAULT_SETTINGS,
    escapeHtml: niEscHtml,
    escapeAttr: niEscAttr,
    saveSettings: niSaveSettings,
    saveStageSettings: niSaveStageRuntimeSettings,
    saveSettingsDebounced,
    canUseDerived: canUseDerivedModules,
    callCleanApi,
    callApiSeq,
    getContext,
    getChatMetadata: () => chat_metadata,
    persistChatMetadata: saveMetadataDebounced,
    hasCurrentChat: () => !!getCurrentChatId?.(),
    switchPage: niSwitchPage,
    renderVectorStageSelector: niRenderVecStageSelector,
    updateVectorOffButton: niUpdateVecOffBtn,
    ensureChunksLoaded: (...args) => niEnsureChunksLoaded(...args),
    buildStagesWithChunksIfNeeded: (...args) => niBuildStagesWithChunksIfNeeded(...args),
    hasLoadedChunks: (...args) => niHasLoadedChunks(...args),
    renderUserSubUI: niRenderUserSubUI,
    syncRoleplayToDepth: niSyncRoleplayToDepth,
    getUserSubConfig: niGetUserSubConfig,
    isUserSubPlayMode: niIsUserSubPlayMode,
    isUserSubSelectedChar: niIsUserSubSelectedChar,
    isUserSubReplaceSelectedChar: niIsUserSubReplaceSelectedChar,
    getActiveUserSubNames: niGetActiveUserSubNames,
    getSelectedUserSubCharName: niGetSelectedUserSubCharName,
    getUserSubAliasOverride: niGetUserSubAliasOverride,
    userSubAliasKind: niUserSubAliasKind,
    userSubAliasIsActive: niUserSubAliasIsActive,
    userSubStageReached: niUserSubStageReached,
    userSubAliasKey: niUserSubAliasKey,
    setTimeout: (...args) => setTimeout(...args),
    clearTimeout: (...args) => clearTimeout(...args),
    AbortController,
});

const {
    niHeavyPartFileName,
    niHeavyPartFileNames,
    niStripCharAiRuntime,
    niServerUploadJson,
    niServerLoadJsonByNames,
    niApplyHeavyCore,
    niApplyHeavyChunks,
    niApplyStages,
    niHasLoadedChunks,
    niServerSaveHeavy,
    niServerSaveStages,
    niServerLoadHeavy,
    niServerLoadStages,
    niEnsureChunksLoaded,
    niBuildStagesWithChunksIfNeeded,
    niServerDeleteHeavy,
    _niStripHeavy,
    niRenderNovelLibrary,
    niSetNovelLibraryPageSize,
    niSetNovelLibraryPage,
    niChangeNovelLibraryPage,
    niSaveNovelSnapshot,
    niUpdateNovelSnapshot,
    niRenameNovelSnapshot,
    niLoadNovelSnapshot,
    niDeleteNovelSnapshot,
    niExportData,
    niImportData,
    niClearVecCache,
    niClearAllData,
} = createStorageController({
    S,
    extension_settings,
    EXT_NAME,
    DEFAULT_SETTINGS,
    DB_STORE,
    NI_UPLOAD_LABEL,
    NI_UPLOAD_HINT,
    q,
    getRequestHeaders,
    normalizePlotCollections,
    niSyncSubPlotStageAssignments,
    niEnsurePlotNodeId,
    niMaybeMigrateLegacyDeviationToChat: (...args) => niMaybeMigrateLegacyDeviationToChat(...args),
    buildStages,
    canUseDerivedModules,
    dbCloneNovelKey,
    niReconcileVecStateFromDb,
    niGetWorldCategories: (...args) => niGetWorldCategories(...args),
    niSaveSettings,
    saveSettingsDebounced,
    niResetNovelWorkspace,
    niLoadDeviationStateFromChat: (...args) => niLoadDeviationStateFromChat(...args),
    niClearLegacyDeviationSettings: (...args) => niClearLegacyDeviationSettings(...args),
    niSyncDeviationResultUI: (...args) => niSyncDeviationResultUI(...args),
    niSaveDeviationChatState: (...args) => niSaveDeviationChatState(...args),
    renderPlots,
    renderCharacters,
    renderChunkList: (...args) => renderChunkList(...args),
    niRenderWorldSettings: (...args) => niRenderWorldSettings(...args),
    niSyncCleanButtonState: (...args) => niSyncCleanButtonState(...args),
    dbLoadByNovel,
    getVectorFingerprint,
    vecToBytes,
    bytesToVecs,
    vecToBuffer,
    dbOpen,
    dbClearNovel,
    setBtn: (...args) => setBtn(...args),
    fetch,
    document,
    Blob,
    URL,
    FileReader,
    alert,
    confirm,
    prompt,
    toastr: globalThis.toastr,
});

niAutosave = createAutosaveController({
    state: S,
    getSettings: () => extension_settings[EXT_NAME] || {},
    saveSettingsDebounced,
    saveNovelSnapshot: (...args) => niSaveNovelSnapshot(...args),
    updateNovelSnapshot: (...args) => niUpdateNovelSnapshot(...args),
    renderNovelLibrary: () => niRenderNovelLibrary(),
});

const {
    niOnDrop,
    niOnFile,
    niApplyFile,
    getCfgKb,
    niOnKbChange,
    renderChunkList,
    chunkStatStyle,
    setChunkStat,
    niCleanConcurrencyLimit,
    niBuildCleanTask,
    niBuildCleanMessages,
    niRebuildStructuredDataFromChunks,
    niProcessCleanChunk,
    niStartClean,
    niRetryFailed,
    niSkipChunk,
    niRunSingleChunk,
    niPauseClean,
    setBtn,
    niSyncCleanProgressHint,
    niSyncCleanButtonState,
    niResetCleanRuntimeForRestart,
    niHandleCleanButtonClick,
} = createCleaningController({
    state: S,
    getSettings: () => extension_settings[EXT_NAME] || {},
    defaultSettings: DEFAULT_SETTINGS,
    cleanPrompt: CLEAN_PROMPT,
    q,
    sv,
    alert,
    confirmRestart: async ({ done, total }) => (await Popup.show.confirm(
        '重新清洗当前小说？',
        `<p>当前已完成 ${done}/${total} 段。</p>`
        + '<p>重新清洗会清空当前小说的压缩正文、剧情节点、角色资料、阶段划分与向量索引，并从第一段重新调用 API。</p>'
        + '<p>如果只是补齐失败或未完成的分段，请取消后点击“续跑清洗”。</p>',
        { okButton: '确认重新清洗', cancelButton: '取消', defaultResult: POPUP_RESULT.NEGATIVE },
    )) === POPUP_RESULT.AFFIRMATIVE,
    toastr: globalThis.toastr,
    fingerprintArrayBuffer: niFingerprintArrayBuffer,
    resetNovelWorkspace: niResetNovelWorkspace,
    serverLoadHeavy: niServerLoadHeavy,
    rechunkPreservingCompleted: niRechunkPreservingCompleted,
    remapVectorSourceChunkIndices: dbRemapSourceChunkIndices,
    resetChunkDerivedState: niResetChunkDerivedState,
    populateStyleChunkSelector: (...args) => niStylePopulateChunkSel(...args),
    saveSettings: niSaveSettings,
    ensureChunksLoaded: niEnsureChunksLoaded,
    hasLoadedChunks: niHasLoadedChunks,
    concurrencyLimit,
    mergeCharacters,
    mergeCharacterAliases,
    mergePlots,
    restorePlotCheckpointMemory,
    restoreCharacterMemory,
    sortPlotsByStoryOrder: niSortPlotsByStoryOrder,
    rebuildStageMapFromPlotStageIdx,
    syncSubPlotStageAssignments: niSyncSubPlotStageAssignments,
    callCleanApi,
    prepareCleanRequest: niCleanRequests.prepareCleanRequest,
    callCleanTaskApi: niCleanRequests.callCleanTaskApi,
    finishCleanRequest: niCleanRequests.finishCleanRequest,
    capturePlotCheckpointMemory,
    captureCharacterMemory,
    renderPlots,
    renderCharacters,
    buildStages,
    clearNovelVectors: dbClearNovel,
    onNovelFileLoaded: fileName => {
        niAutosave.setSourceFileName(fileName);
        niAutosave.schedule({ immediate: true });
    },
});

Object.assign(window, {
    niOnDrop,
    niOnFile,
    niOnKbChange,
    niStartClean,
    niRetryFailed,
    niSkipChunk,
    niRunSingleChunk,
    niPauseClean,
    niUpdateNovelSnapshot,
    niRenameNovelSnapshot,
    niExportData,
    niImportData,
    niClearVecCache,
    niClearAllData,
    niStartVec,
    niVecFillMissing,
    niToggleStagePanel,
    niRenderVecStageSelector,
});

function niResolveTransbookPlotStageIdx(plot) {
    const normalize = value => {
        const stageIdx = parseInt(value, 10);
        return Number.isFinite(stageIdx) && stageIdx > 0 ? stageIdx : null;
    };
    const direct = normalize(plot?.stageIdx) ?? normalize(plot?._plotRef?.stageIdx);
    if (direct != null) return direct;

    const type = plot?._type || plot?.type || plot?._plotRef?.type || 'main';
    const rawPlot = plot?._plotRef || plot;
    if (type === 'sub') return normalize(niResolveSubPlotStageIdx(rawPlot));
    if (type !== 'main' && type !== 'pivot') return null;

    const sourceIdx = parseInt(plot?._sourceIdx ?? plot?._originalIdx, 10);
    if (!Number.isFinite(sourceIdx) || sourceIdx < 0) return null;
    const combinedIdx = type === 'pivot' ? (S.plots?.main?.length || 0) + sourceIdx : sourceIdx;
    return normalize(S.stageMap?.[combinedIdx] ?? S.stageMap?.[String(combinedIdx)]);
}

const {
    niTbSyncPauseUI,
    niTbSetPaused,
    niTbTogglePaused,
    niUpgradeLegacyTbDefaultPrompts,
    niTbGetImmersionAppend,
    niTbFrontierStage,
    niTbAdvanceFrontier,
    niGetTbNodes,
    niGetTbStages,
    niTbReconcileCurrentNode,
    niTbGetInjectionNode,
    niTbSetCurrentIdx,
    niTbStageView,
    niTbUnpinView,
    niTbSaveState,
    niTbLoadState,
    niGetTbStoryBarHtml,
    niEsc,
    niTbBuildStageListHtml,
    niTbBuildNodePanelHtml,
    niTbGetSlots,
    niTbCalcPos,
    niTbCardHTML,
    niTbBuildTrack,
    niTbAnimateTo,
    niTbCardClick,
    niTbSyncMeta,
    niTbRefreshNodePanel,
    niTbToggleCheck,
    niTbUnarchive,
    niTbShowStageDone,
    niTbWriteAdvancePrompt,
    niTbWriteOpeningPrompt,
    niTbGenerateInfer,
    niTbInjectCSS,
    niTbRenderStoryBar,
    niRefreshStorybarTheme,
    niTbBindEvents,
    niTbBindBarEvents,
    niTbBindNodePanelEvents,
    niTbToggleDropPanel,
    niTbRebuildStageList,
    niTbInitSettingsUI,
    niTbPeekPendingAdvancePrompt,
    niTbConsumePendingAdvancePrompt,
    niTbResetPromptRuntimeState,
    niTbConsumePendingPickInjection,
    niTbPeekPendingPickInjection,
} = createTransbookController({
    state: S,
    defaultSettings: DEFAULT_SETTINGS,
    extensionSettings: extension_settings,
    extensionName: EXT_NAME,
    document,
    globalWindow: window,
    logger: console,
    dollar: $,
    getContext,
    getAllPlotsInStoryOrder,
    ensurePlotNodeId: niEnsurePlotNodeId,
    resolveStageIdx: niResolveTransbookPlotStageIdx,
    comparePlotOrder: niComparePlotOrder,
    saveSettingsDebounced,
    normalizePageSize: niNormalizeStagePageSize,
    buildListPaginationHtml: niBuildListPaginationHtml,
    callCleanApi,
    applyStatusbarTheme: niApplyStatusbarTheme,
    applyUserSubstitution: niApplyUserSubstitution,
    getUserSubConfig: niGetUserSubConfig,
    isUserSubReplaceSelectedChar: niIsUserSubReplaceSelectedChar,
    isUserSubSelectedChar: niIsUserSubSelectedChar,
    isUserSubPlayMode: niIsUserSubPlayMode,
    getCharAiShowEnabled: niGetCharAiShowEnabled,
    getCharAiProfile: niGetCharAiProfile,
    getDeviationGuideText: () => {
        try { return String(niGetDeviationGuideText({ preferUI: false }) || '').trim(); } catch (_) { return ''; }
    },
    togglePanel: niTogglePanel,
    popSetVisible: (...args) => window.niPopSetVisible?.(...args),
    popSyncVisibility: (...args) => window.niPopSyncVisibility?.(...args),
    // 归档 / 取消归档后刷新「注入一览」的下一轮预算
    onProgressChanged: () => niInjRenderSoon(),
    setTransBookMode: niSetTransBookMode,
    syncTransBookToggleUI: niSyncTransBookToggleUI,
    setTimeout: (...args) => setTimeout(...args),
    requestAnimationFrame: (...args) => requestAnimationFrame(...args),
    Event,
    defaultAdvancePrompt: TB_DEFAULT_ADVANCE_PROMPT,
    defaultInferPrompt: TB_DEFAULT_INFER_PROMPT,
    defaultOpeningPrompt: TB_DEFAULT_OPENING_PROMPT,
    defaultOngoingPrompt: TB_DEFAULT_ONGOING_PROMPT,
    defaultImmersionPrompt: TB_DEFAULT_IMMERSION_PROMPT,
    legacyAdvancePrompt: TB_LEGACY_ADVANCE_PROMPT,
    legacyOpeningPrompt: TB_LEGACY_OPENING_PROMPT,
    legacyOngoingPrompt: TB_LEGACY_ONGOING_PROMPT,
});
// 合并角色数据
// ============================================================

// ============================================================
// 合并剧情数据，计算所属阶段
// ============================================================
async function dbRemapSourceChunkIndices(indexMap) {
    if (!(indexMap instanceof Map) || !indexMap.size || !S.novelKey) return 0;
    await dbOpen();
    return new Promise((resolve, reject) => {
        const tx = S.db.transaction(DB_STORE, 'readwrite');
        const idx = tx.objectStore(DB_STORE).index('novelKey');
        const req = idx.openCursor(S.novelKey);
        let updated = 0;
        req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) return;
            const row = cursor.value || {};
            const oldSource = Number(row.sourceChunkIdx);
            if (indexMap.has(oldSource)) {
                row.sourceChunkIdx = indexMap.get(oldSource);
                cursor.update(row);
                updated++;
            }
            cursor.continue();
        };
        tx.oncomplete = () => resolve(updated);
        tx.onerror = () => reject(tx.error);
    });
}

function mergePlots(incoming, chunkIndex) {
    // stageMap key = main数组下标，不能用 chunkIndex 直接查。
    // 这里只记录 _chunkIdx，stageIdx 由 niConfirmStageMap 事后统一回填。
    // 若阶段已划分且当前节点是续跑补充的，通过已有节点的 _chunkIdx 反查阶段号。
    let stageIdx = null;
    if (S.stageMapN > 0) {
        // 在已有节点中找同 chunkIndex 的节点，借用其 stageIdx
        const ref = [...(S.plots.main || []), ...(S.plots.sub || []), ...(S.plots.pivot || [])]
            .find(p => p._chunkIdx === chunkIndex && p.stageIdx != null);
        if (ref) {
            stageIdx = ref.stageIdx;
        }
    }

    const plots = niNormalizeIncomingPlots(incoming)
        .map((plot, index) => ({ ...(plot || {}), _sourceIdx: index }))
        .sort((a, b) => {
            const ai = niFiniteNumber(a._sourceIdx, 0);
            const bi = niFiniteNumber(b._sourceIdx, 0);
            return niPlotChunkOrder(a, ai) - niPlotChunkOrder(b, bi) ||
                niPlotTypeRank(a) - niPlotTypeRank(b) ||
                ai - bi;
        });
    plots.forEach((p, localIndex) => {
        const bucket = ['main', 'sub', 'pivot'].includes(p.type) ? p.type : 'main';
        const chunkOrder = niPlotChunkOrder(p, p._sourceIdx ?? localIndex);
        const newPlot = {
            _nodeId: p._nodeId || p.node_id || p.nodeId || p.id || `${bucket}:${chunkIndex}:${chunkOrder}:${niHashShort(`${p.title || ''}\n${p.body || ''}`)}`,
            type: bucket,
            title: p.title || '（无标题）',
            body: p.body || '',
            sub_notes: p.sub_notes || [],
            branch_links: p.branch_links || [],
            time: p.time || '',
            location: p.location || '',
            stageIdx,
            stageLabel: stageIdx != null ? `第 ${stageIdx} 阶段` : null,
            _chunkIdx: chunkIndex,
            _chunkOrder: chunkOrder,
        };
        const manualOrder = niPlotManualOrder(p);
        if (manualOrder != null) newPlot._manualOrder = manualOrder;
        niEnsurePlotNodeId(newPlot, bucket, localIndex);
        S.plots[bucket].push({
            ...newPlot,
        });
    });
}

// ============================================================
// 剧情渲染
// ============================================================
function niNormalizeUserSubMode(mode) {
    return mode === 'play' ? 'play' : DEFAULT_SETTINGS.userSubMode;
}

function niCloneUserSubAliases(aliases) {
    return Array.isArray(aliases)
        ? aliases.filter(alias => alias && typeof alias === 'object').map(alias => ({ ...alias }))
        : [];
}

function niCreateUserSubConfig(source = null, legacyAliasStates = null) {
    const src = source && typeof source === 'object' ? source : {};
    const sourceStates = src.aliasStates && typeof src.aliasStates === 'object'
        ? src.aliasStates
        : legacyAliasStates;
    return {
        version: 1,
        userSubEnabled: !!(src.userSubEnabled ?? DEFAULT_SETTINGS.userSubEnabled),
        userSubMode: niNormalizeUserSubMode(src.userSubMode),
        userSubCharIdx: src.userSubCharIdx == null ? DEFAULT_SETTINGS.userSubCharIdx : String(src.userSubCharIdx),
        userSubAliases: niCloneUserSubAliases(src.userSubAliases),
        aliasStates: sourceStates && typeof sourceStates === 'object' ? { ...sourceStates } : {},
    };
}

function niGetLegacyUserSubChatStates() {
    try {
        const states = getContext()?.chat?.[0]?.ni_user_sub?.aliasStates;
        return states && typeof states === 'object' ? states : {};
    } catch (_) {
        return {};
    }
}

function niResizeDeviationFactInlineInput(input) {
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.max(24, input.scrollHeight)}px`;
}

function niAppendDeviationFactInlineDraft() {
    const list = q('#ni-dev-facts-list');
    const addButton = q('#ni-dev-fact-add');
    if (!list || !addButton) return null;
    const index = list.querySelectorAll('.ni-dev-fact-inline-input').length;
    const row = document.createElement('div');
    row.className = 'ni-dev-fact-row ni-dev-fact-row-editing';
    row.innerHTML = `<div class="ni-dev-fact-main"><span class="ni-dev-fact-status">事实</span><textarea class="ni-dev-fact-inline-input" data-fact-id="" data-fact-kind="fact" rows="1" spellcheck="false" aria-label="编辑当前分支事实第 ${index + 1} 条" placeholder="输入新的当前分支事实…"></textarea><button type="button" class="ni-dev-fact-remove" aria-label="去除当前分支事实第 ${index + 1} 条" title="去除">去除</button></div>`;
    addButton.before(row);
    const input = row.querySelector('.ni-dev-fact-inline-input');
    niResizeDeviationFactInlineInput(input);
    input?.focus();
    return input;
}

let _niDetachedUserSubConfig = null;

function niGetUserSubConfig() {
    const hasChat = !!getCurrentChatId?.();
    if (!hasChat || !chat_metadata || typeof chat_metadata !== 'object') {
        _niDetachedUserSubConfig = _niDetachedUserSubConfig || niCreateUserSubConfig();
        return _niDetachedUserSubConfig;
    }

    const globalCfg = extension_settings[EXT_NAME] || {};
    let cfg = chat_metadata[NI_USER_SUB_CHAT_META_KEY];
    if (!cfg || typeof cfg !== 'object') {
        const shouldMigrateGlobal = globalCfg[NI_USER_SUB_CHAT_MIGRATION_KEY] !== true;
        cfg = niCreateUserSubConfig(
            shouldMigrateGlobal ? globalCfg : null,
            niGetLegacyUserSubChatStates(),
        );
        chat_metadata[NI_USER_SUB_CHAT_META_KEY] = cfg;
        saveMetadataDebounced();
    } else {
        const normalized = niCreateUserSubConfig(cfg, niGetLegacyUserSubChatStates());
        Object.keys(cfg).forEach(key => delete cfg[key]);
        Object.assign(cfg, normalized);
    }

    if (globalCfg[NI_USER_SUB_CHAT_MIGRATION_KEY] !== true) {
        globalCfg[NI_USER_SUB_CHAT_MIGRATION_KEY] = true;
        saveSettingsDebounced();
    }
    return cfg;
}

async function niPersistUserSubConfig({ immediate = false } = {}) {
    if (!getCurrentChatId?.()) return;
    try {
        if (immediate) {
            const ctx = getContext();
            if (typeof ctx?.saveMetadata === 'function') {
                await ctx.saveMetadata();
                return;
            }
        }
        saveMetadataDebounced();
    } catch (e) {
        console.warn('[NI] 用户代入聊天配置保存失败:', e);
    }
}

function niIsUserSubPlayMode(cfg = niGetUserSubConfig()) {
    return niNormalizeUserSubMode(cfg.userSubMode) === 'play';
}

function niIsUserSubSelectedChar(idx, cfg = niGetUserSubConfig()) {
    if (!cfg.userSubEnabled) return false;
    return parseInt(cfg.userSubCharIdx, 10) === idx;
}

function niIsUserSubReplaceSelectedChar(idx, cfg = niGetUserSubConfig()) {
    return niIsUserSubSelectedChar(idx, cfg) && !niIsUserSubPlayMode(cfg);
}

function niUserSubDefaultAliasesForChar(charIdx) {
    const idx = parseInt(charIdx, 10);
    const c = S.characters[idx];
    if (!c?.name) return [];
    const firstStage = getCharFirstStage(c) || '';
    const out = [{
        text: c.name,
        firstStage,
        kind: 'primary',
    }];
    (Array.isArray(c.aliases) ? c.aliases : []).forEach(alias => {
        const text = (alias?.text || '').trim();
        if (!text || text === c.name) return;
        const kind = String(alias.kind || 'alias').trim() || 'alias';
        const aliasStage = getCharFirstStage({ _firstChunkIdx: alias._chunkIdx }) || firstStage;
        out.push({
            text,
            firstStage: aliasStage,
            kind,
        });
    });
    const seen = new Set();
    return out.filter(alias => {
        const key = `${alias.text}@@${alias.firstStage}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

function niUserSubAliasLookupKey(text, kind = '') {
    return `${String(text || '').trim()}@@${String(kind || '').trim().toLowerCase()}`;
}

function niNormalizeUserSubAliasesForSelectedChar(cfg) {
    const idx = parseInt(cfg.userSubCharIdx, 10);
    const c = S.characters[idx];
    if (!c?.name || !Array.isArray(cfg.userSubAliases)) return false;

    const firstStage = getCharFirstStage(c) || '';
    const byTextKind = new Map();
    const byText = new Map();
    const addStage = (text, kind, stage) => {
        const t = String(text || '').trim();
        if (!t) return;
        const k = String(kind || '').trim().toLowerCase();
        const s = String(stage || '');
        if (!s) return;
        byTextKind.set(niUserSubAliasLookupKey(t, k), s);
        if (!byText.has(t)) byText.set(t, s);
    };

    addStage(c.name, 'primary', firstStage);
    (Array.isArray(c.aliases) ? c.aliases : []).forEach(alias => {
        const text = String(alias?.text || '').trim();
        if (!text) return;
        const kind = String(alias?.kind || 'alias').trim() || 'alias';
        const stage = getCharFirstStage({ _firstChunkIdx: alias._chunkIdx }) || firstStage;
        addStage(text, kind, stage);
    });

    let changed = false;
    let states = null;
    let statesChanged = false;
    cfg.userSubAliases.forEach(alias => {
        if (!alias?.text || niUserSubAliasKind(alias) === 'custom') return;
        const stage = byTextKind.get(niUserSubAliasLookupKey(alias.text, alias.kind)) ||
            byText.get(String(alias.text || '').trim());
        if (!stage || String(alias.firstStage || '') === String(stage)) return;

        const oldKey = niUserSubAliasKey(alias);
        alias.firstStage = String(stage);
        changed = true;
        const newKey = niUserSubAliasKey(alias);
        if (oldKey && oldKey !== newKey) {
            states = states || { ...niGetUserSubChatStates() };
            if (Object.prototype.hasOwnProperty.call(states, oldKey)) {
                states[newKey] = states[oldKey];
                delete states[oldKey];
                statesChanged = true;
            }
        }
    });

    if (statesChanged) niSaveUserSubChatStates(states).catch(e => console.warn('[NI] 用户代入称呼阶段迁移失败:', e));
    if (changed) niPersistUserSubConfig();
    return changed;
}

function niUserSubStageReached(firstStage) {
    const si = parseInt(firstStage, 10);
    if (!si || si <= 0 || S.stageMapN <= 0) return true;
    for (let i = si; i <= S.stageMapN; i++) {
        if (S.stageStates[i] !== false) return true;
    }
    return false;
}

function niUserSubAliasKey(alias) {
    return `${alias?.text || ''}@@${alias?.firstStage || ''}`;
}

function niGetUserSubChatStates() {
    const states = niGetUserSubConfig()?.aliasStates;
    return states && typeof states === 'object' ? states : {};
}

async function niSaveUserSubChatStates(states) {
    try {
        niGetUserSubConfig().aliasStates = { ...states };
        await niPersistUserSubConfig({ immediate: true });
    } catch (e) {
        console.warn('[NI] 用户代入称呼状态保存失败:', e);
    }
}

function niGetUserSubAliasOverride(alias) {
    const states = niGetUserSubChatStates();
    const key = niUserSubAliasKey(alias);
    if (Object.prototype.hasOwnProperty.call(states, key)) return !!states[key];
    if (alias?.state === 'manual_on') return true;
    if (alias?.state === 'manual_off') return false;
    return null;
}

function niUserSubAliasKind(alias) {
    return String(alias?.kind || 'custom').trim().toLowerCase();
}

function niUserSubAliasIsActive(alias) {
    if (!alias?.text) return false;
    const override = niGetUserSubAliasOverride(alias);
    if (override !== null) return override;
    return niUserSubStageReached(alias.firstStage);
}

function niReadUserSubAliasesFromUI() {
    const rows = [...qa('#ni-user-sub-list .ni-user-sub-row')];
    return rows.map(row => {
        const text = row.querySelector('.ni-user-sub-name')?.value?.trim() || '';
        const firstStage = row.dataset.firstStage || '';
        const kind = row.dataset.aliasKind || 'custom';
        return { text, firstStage, kind };
    }).filter(a => a.text);
}

function niReadUserSubAliasFromRow(row) {
    return {
        text: row?.querySelector('.ni-user-sub-name')?.value?.trim() || '',
        firstStage: row?.dataset.firstStage || '',
    };
}

async function niSaveUserSubRowState(row) {
    const alias = niReadUserSubAliasFromRow(row);
    if (!alias.text) return;
    const states = { ...niGetUserSubChatStates() };
    states[niUserSubAliasKey(alias)] = !!row.querySelector('.ni-user-sub-enabled')?.checked;
    await niSaveUserSubChatStates(states);
}

async function niMigrateUserSubRowState(row) {
    const oldKey = row?.dataset.aliasKey || '';
    const alias = niReadUserSubAliasFromRow(row);
    const newKey = niUserSubAliasKey(alias);
    if (!alias.text || !oldKey || oldKey === newKey) return;
    const states = { ...niGetUserSubChatStates() };
    if (Object.prototype.hasOwnProperty.call(states, oldKey)) {
        states[newKey] = states[oldKey];
        delete states[oldKey];
        await niSaveUserSubChatStates(states);
    }
    row.dataset.aliasKey = newKey;
}

async function niDeleteUserSubRowState(row) {
    const oldKey = row?.dataset.aliasKey || '';
    if (!oldKey) return;
    const states = { ...niGetUserSubChatStates() };
    if (Object.prototype.hasOwnProperty.call(states, oldKey)) {
        delete states[oldKey];
        await niSaveUserSubChatStates(states);
    }
}

function niUserSubStageLabel(firstStage) {
    const si = parseInt(firstStage, 10);
    const cnNums = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    const n = si > 0 && si <= 10 ? cnNums[si] : String(si || '');
    return si > 0 ? `${n}阶段` : '全程';
}

function niRenderUserSubUI() {
    const cfg = niGetUserSubConfig();
    const chk = q('#ni-user-sub-chk');
    const state = q('#ni-user-sub-state');
    const row = q('#ni-user-sub-switch-row');
    const sel = q('#ni-user-sub-char');
    const list = q('#ni-user-sub-list');
    if (!chk || !state || !sel || !list) return;

    const enabled = !!cfg.userSubEnabled;
    chk.checked = enabled;
    state.textContent = enabled ? '开' : '关';
    row?.classList.toggle('ni-switch-off', !enabled);

    const mode = niNormalizeUserSubMode(cfg.userSubMode);
    q('#ni-user-sub-mode')?.querySelectorAll('.ni-user-sub-mode-btn').forEach(btn => {
        const isOn = btn.dataset.userSubMode === mode;
        btn.classList.toggle('on', isOn);
        btn.setAttribute('aria-pressed', String(isOn));
    });

    // 从配置同步当前选择，保证切换聊天/页面后选中状态不丢失
    sel.value = cfg.userSubCharIdx ?? '';
    niRenderUserSubCharPicker('');
    niUpdateUserSubCharLabel();

    niNormalizeUserSubAliasesForSelectedChar(cfg);
    const aliases = (cfg.userSubAliases || []).slice()
        .sort((a, b) => (parseInt(a.firstStage || 0, 10) || 0) - (parseInt(b.firstStage || 0, 10) || 0));
    list.innerHTML = aliases.length
        ? aliases.map((a, i) => {
            const active = niUserSubAliasIsActive(a);
            const aliasKey = niUserSubAliasKey(a);
            const aliasKind = a.kind || 'custom';
            const stageLabel = niUserSubStageLabel(a.firstStage);
            return `<div class="ni-user-sub-row" data-row-idx="${i}" data-alias-key="${niEscAttr(aliasKey)}" data-alias-kind="${niEscAttr(aliasKind)}" data-first-stage="${niEscAttr(a.firstStage || '')}">
              <label class="ni-user-sub-check" title="是否替换为 <user>">
                <input class="ni-user-sub-enabled" type="checkbox"${active ? ' checked' : ''}>
                <span class="ni-user-sub-box"><i class="ti ti-check"></i></span>
              </label>
              <input class="ni-cef-input ni-user-sub-name" value="${niEscAttr(a.text || '')}" placeholder="称呼">
              <span class="ni-user-sub-stage-tag">${niEscHtml(stageLabel)}</span>
              <button class="ni-user-sub-del" title="删除称呼"><i class="ti ti-x"></i></button>
            </div>`;
        }).join('')
        : '<div class="ni-empty" style="padding:8px 0">请选择角色或添加称呼</div>';
    niSyncUserSubPromptPreview();
}

// ── 用户代入「代入角色」可搜索选择器（复用剧情 picker 的交互模式，独立 class 命名） ──

function niRenderUserSubCharPicker(query = '') {
    const list = q('#ni-user-sub-char-list');
    const hidden = q('#ni-user-sub-char');
    if (!list || !hidden) return;
    const keyword = String(query || '').trim().toLocaleLowerCase();
    const visible = (S.characters || []).map((c, i) => ({ c, i }))
        .filter(({ c }) => !keyword || String(c.name || '').toLocaleLowerCase().includes(keyword));
    const selectedIdx = hidden.value;
    const html = [];
    visible.forEach(({ c, i }) => {
        const fs = getCharFirstStage(c);
        const stage = fs != null ? `初次登场：${niUserSubStageLabel(fs)}` : '';
        const selected = String(i) === selectedIdx;
        html.push(`<button type="button" class="ni-char-picker-option${selected ? ' on' : ''}" data-char-idx="${i}" role="option" aria-selected="${selected ? 'true' : 'false'}">
      <span class="ni-char-picker-option-title">${niEscHtml(c.name || `角色${i + 1}`)}</span>
      ${stage ? `<span class="ni-char-picker-option-stage">${niEscHtml(stage)}</span>` : ''}
    </button>`);
    });
    if (!visible.length) {
        html.push(`<div class="ni-char-picker-empty">没有匹配的角色</div>`);
    }
    list.innerHTML = html.join('');
}

function niUpdateUserSubCharLabel() {
    const hidden = q('#ni-user-sub-char');
    const label = q('#ni-user-sub-char-label');
    if (!hidden || !label) return;
    const idx = parseInt(hidden.value, 10);
    const c = Number.isFinite(idx) ? (S.characters || [])[idx] : null;
    label.textContent = c?.name ? c.name : '选择角色';
}

function niToggleUserSubCharPicker(force = null) {
    const panel = q('#ni-user-sub-char-panel');
    const toggle = q('#ni-user-sub-char-toggle');
    const search = q('#ni-user-sub-char-search');
    if (!panel || !toggle) return;
    const shouldOpen = force == null ? panel.style.display === 'none' : !!force;
    if (!shouldOpen) {
        niCloseUserSubCharPicker();
        return;
    }
    niRenderUserSubCharPicker(search?.value || '');
    niUpdateUserSubCharLabel();
    panel.style.display = '';
    toggle.setAttribute('aria-expanded', 'true');
    setTimeout(() => search?.focus(), 0);
}

function niCloseUserSubCharPicker() {
    const panel = q('#ni-user-sub-char-panel');
    const toggle = q('#ni-user-sub-char-toggle');
    if (panel) panel.style.display = 'none';
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
}

function niSelectUserSubChar(idx) {
    const hidden = q('#ni-user-sub-char');
    if (!hidden) return;
    hidden.value = String(idx == null ? '' : idx);
    niUpdateUserSubCharLabel();
    niCloseUserSubCharPicker();
}

async function niSaveUserSubFromUI({ rerender = false } = {}) {
    const cfg = niGetUserSubConfig();
    const chk = q('#ni-user-sub-chk');
    const sel = q('#ni-user-sub-char');
    const aliasRows = qa('#ni-user-sub-list .ni-user-sub-row');
    const hasLoadedCharacterOptions = !!sel && (S.characters?.length || 0) > 0;
    if (chk) cfg.userSubEnabled = chk.checked;
    cfg.userSubMode = niNormalizeUserSubMode(q('#ni-user-sub-mode .ni-user-sub-mode-btn.on')?.dataset.userSubMode ?? cfg.userSubMode);
    // 小说重数据尚未载入时，角色下拉只有占位项。此时切换总开关不能把聊天里已保存的角色和称呼清空。
    if (hasLoadedCharacterOptions) cfg.userSubCharIdx = sel.value;
    if (hasLoadedCharacterOptions || aliasRows.length > 0) cfg.userSubAliases = niReadUserSubAliasesFromUI();
    await niPersistUserSubConfig();
    niRefreshUserSubDependents({ rerenderUserSub: rerender });
}

function niRefreshUserSubDependents({ rerenderUserSub = false } = {}) {
    if (rerenderUserSub) niRenderUserSubUI();
    else niSyncUserSubPromptPreview();
    niSyncRoleplayToDepth();
    renderCharacters();
}

function niEscapeRegExp(s) {
    return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function niGetActiveUserSubNames() {
    const cfg = niGetUserSubConfig();
    if (!cfg.userSubEnabled) return [];
    const seen = new Set();
    return (cfg.userSubAliases || [])
        .filter(niUserSubAliasIsActive)
        .map(a => (a.text || '').trim())
        .filter(name => name && name !== '<user>' && !/^user$/i.test(name))
        .sort((a, b) => b.length - a.length)
        .filter(name => {
            if (seen.has(name)) return false;
            seen.add(name);
            return true;
        });
}

function niUserSubAliasText(alias) {
    return String(alias?.text || alias?.name || alias?.alias || alias?.title || '').trim();
}

function niUserSubAliasIsTitle(alias) {
    return String(alias?.kind || alias?.type || '').trim().toLowerCase() === 'title';
}

function niGetActiveUserSubIdentityNames() {
    const cfg = niGetUserSubConfig();
    if (!cfg.userSubEnabled) return [];
    const seen = new Set();
    return (cfg.userSubAliases || [])
        .filter(niUserSubAliasIsActive)
        .filter(alias => !niUserSubAliasIsTitle(alias))
        .map(niUserSubAliasText)
        .filter(name => name && name !== '<user>' && !/^user$/i.test(name))
        .sort((a, b) => b.length - a.length)
        .filter(name => {
            if (seen.has(name)) return false;
            seen.add(name);
            return true;
        });
}

function niGetUserSubTitleNames() {
    const cfg = niGetUserSubConfig();
    if (!cfg.userSubEnabled) return [];
    const seen = new Set();
    const titles = [];
    const add = (name) => {
        const n = String(name || '').trim();
        if (!n || n === '<user>' || /^user$/i.test(n) || seen.has(n)) return;
        seen.add(n);
        titles.push(n);
    };
    (cfg.userSubAliases || [])
        .filter(niUserSubAliasIsActive)
        .filter(niUserSubAliasIsTitle)
        .forEach(alias => add(niUserSubAliasText(alias)));
    return titles.sort((a, b) => b.length - a.length);
}

function niGetUserSubstitutionNames() {
    const cfg = niGetUserSubConfig();
    if (!cfg.userSubEnabled) return [];
    const seen = new Set();
    const names = [];
    const add = (name) => {
        const n = String(name || '').trim();
        if (!n || n === '<user>' || /^user$/i.test(n) || seen.has(n)) return;
        seen.add(n);
        names.push(n);
    };
    const addWithShortNames = (name) => {
        const n = String(name || '').trim();
        if (!n) return;
        add(n);
        niCharPresenceTerms({ name: n, aliases: [] }).forEach(add);
    };
    const primaryName = niGetSelectedUserSubCharName();
    addWithShortNames(primaryName);
    niGetActiveUserSubIdentityNames().forEach(addWithShortNames);
    return names.sort((a, b) => b.length - a.length);
}

function niGetUserSubOutputName() {
    const candidates = [];
    try {
        const ctx = getContext?.();
        candidates.push(ctx?.name1);
    } catch (_) {}
    candidates.push(name1);
    try {
        candidates.push(substituteParams('{{user}}'));
    } catch (_) {}
    const name = candidates
        .map(v => String(v || '').trim())
        .find(v => v && v !== '{{user}}');
    return name || '<user>';
}

function niGetSelectedUserSubCharName() {
    const cfg = niGetUserSubConfig();
    const idx = parseInt(cfg.userSubCharIdx, 10);
    return (S.characters?.[idx]?.name || '').trim();
}

function niGetUserSubPromptState(cfg = niGetUserSubConfig()) {
    if (!cfg.userSubEnabled) return 'boundary';
    return niIsUserSubPlayMode(cfg) ? 'play' : 'replace';
}

function niGetUserSubPromptField(state = niGetUserSubPromptState()) {
    if (state === 'boundary') return 'userSubBoundaryPrompt';
    if (state === 'play') return 'userSubPromptPlay';
    return 'userSubPromptReplace';
}

function niIsLegacyDefaultUserSubPrompt(state, text) {
    if (state !== 'replace') return false;
    const t = String(text || '').trim();
    return /^\[用户代入角色\]\n<user>代表原著角色「[^」]+」。以下称呼只作为同一角色的映射：[\s\S]*。后续正文使用<user>，不要把原名或称呼写成另一个角色。\n\[\/用户代入角色\]$/.test(t);
}

function niGetUserSubCustomPrompt(state = niGetUserSubPromptState(), cfg = extension_settings[EXT_NAME] || {}) {
    const field = niGetUserSubPromptField(state);
    if (typeof cfg[field] !== 'string') return null;
    if (niIsLegacyDefaultUserSubPrompt(state, cfg[field])) return null;
    return cfg[field];
}

function niSaveUserSubPromptFromUI() {
    const ta = q('#ni-user-sub-prompt-preview');
    if (!ta) return;
    const cfg = extension_settings[EXT_NAME] || {};
    cfg[niGetUserSubPromptField(niGetUserSubPromptState())] = ta.value ?? '';
    saveSettingsDebounced();
}

function niBuildDefaultUserSubIdentityPrompt() {
    const cfg = niGetUserSubConfig();
    if (!cfg.userSubEnabled) return '';

    const primaryName = niGetSelectedUserSubCharName();
    const outputName = niGetUserSubOutputName();
    const outputLine = outputName && outputName !== '<user>'
        ? `当前用户显示名是「${outputName}」；<user>与「${outputName}」是同一人。正文中提到该代入角色时优先写「${outputName}」。`
        : `<user>就是当前用户。正文中提到该代入角色时使用 <user>。`;
    const names = [];
    [primaryName, ...niGetActiveUserSubIdentityNames()].forEach(name => {
        const n = (name || '').trim();
        if (n && !names.includes(n)) names.push(n);
    });
    const titleNames = niGetUserSubTitleNames();
    const titleLine = titleNames.length
        ? `以下称谓是他人对 <user> 的身份/礼貌称呼，可在对话和叙述中保留：${titleNames.join('、')}；但它们不得指向另一个独立角色。`
        : '';
    if (!names.length) return '';

    const displayName = primaryName || names[0];
    if (niIsUserSubPlayMode(cfg)) {
        const namesLine = names.length > 1
            ? `「${displayName}」及其别称/称呼（${names.join('、')}）均指向 <user>，不得再把「${displayName}」作为独立NPC演绎。`
            : `「${displayName}」指向 <user>，不得再把「${displayName}」作为独立NPC演绎。`;
        return `[用户代入角色]\n<user>正在扮演原著角色「${displayName}」本人。\n${outputLine}\n${namesLine}\n${titleLine ? `${titleLine}\n` : ''}可将当前剧情时间点以前已经成立的身份、关系与经历作为 <user> 的既有事实。\n当前剧情时间点之后的原著选择、行动和结局只作为参考惯性，不得因为原著中「${displayName}」这样做过，就强制让 <user> 复刻。\n[/用户代入角色]`;
    }
    return `[用户代入角色]\n<user>替换原著角色「${displayName}」在原著中的人生位置。\n${outputLine}\n以下身份名称只指向 <user>：${names.join('、')}。\n${titleLine ? `${titleLine}\n` : ''}在当前分支中，不存在一个与 <user> 同时独立行动的「${displayName}」NPC；看到小说原著片段、剧情节点、角色人设里的身份名称时，都按 <user> 的身份、关系、过往和处境理解。\n输出正文时，身份名使用用户显示名或 <user>；身份/礼貌称谓可以保留为称呼。不要让该原角作为独立NPC出场、说话、行动或承接关系。\n当前剧情时间点之后的原著选择、行动和结局只作为参考惯性，不得强迫 <user> 复刻。\n[/用户代入角色]`;
}

function niBuildUserSubRuntimeGuard() {
    const cfg = niGetUserSubConfig();
    if (!cfg.userSubEnabled) return '';
    const primaryName = niGetSelectedUserSubCharName();
    const names = niGetUserSubstitutionNames();
    if (!primaryName && !names.length) return '';
    const outputName = niGetUserSubOutputName();
    const outputLabel = outputName && outputName !== '<user>' ? `「${outputName}」` : '<user>';
    const sourceNames = names.length ? names.join('、') : primaryName;
    const titleNames = niGetUserSubTitleNames();
    const titleLine = titleNames.length
        ? `以下称谓可作为他人对 ${outputLabel} 的身份/礼貌称呼保留，不需要替换成姓名，但不得指向另一个独立角色：${titleNames.join('、')}。\n`
        : '';
    return `[用户代入强制映射]\n本轮请求中，以下原著身份名称都不是独立角色，而是当前用户 ${outputLabel}：${sourceNames}。\n${titleLine}在阅读聊天历史、角色卡、世界书、小说片段、剧情节点、角色人设和偏差档案时，凡出现这些身份名称，都按 ${outputLabel} 理解。\n输出正文时不得继续使用这些身份名称来指代该用户代入角色；应写 ${outputLabel}。身份/礼貌称谓可按场景保留。除非剧情明确讨论“原著文本中的名字”这个概念，否则不要把这些名称作为可出场 NPC 写出。\n[/用户代入强制映射]`;
}

function niBuildUserSubIdentityPrompt() {
    const cfg = niGetUserSubConfig();
    if (!cfg.userSubEnabled) return '';
    const customPrompt = niGetUserSubCustomPrompt(niGetUserSubPromptState(cfg));
    if (customPrompt !== null) {
        const guard = niBuildUserSubRuntimeGuard();
        return guard ? `${customPrompt.trim()}\n\n${guard}` : customPrompt;
    }
    return niBuildDefaultUserSubIdentityPrompt();
}

function niGetUserSubPromptPreview() {
    const cfg = niGetUserSubConfig();
    if (!cfg.userSubEnabled) {
        return {
            state: '关闭边界',
            text: niBuildUserRoleBoundaryPrompt(),
        };
    }
    const state = niGetUserSubPromptState(cfg);
    const customPrompt = niGetUserSubCustomPrompt(state);
    if (customPrompt !== null) {
        return {
            state: niIsUserSubPlayMode(cfg) ? '扮演模式' : '替换模式',
            text: customPrompt,
        };
    }
    const prompt = niBuildUserSubIdentityPrompt();
    if (!prompt) {
        return {
            state: '尚未生效',
            text: '当前已开启“用户代入角色”，但还没有可注入的代入提示词。\n请先选择代入角色，并至少保留一个有效称呼。有效后会在每次请求前作为隐藏系统提示注入。',
        };
    }
    return {
        state: niIsUserSubPlayMode(cfg) ? '扮演模式' : '替换模式',
        text: prompt,
    };
}

function niSyncUserSubPromptPreview() {
    const ta = q('#ni-user-sub-prompt-preview');
    const state = q('#ni-user-sub-prompt-state');
    if (!ta && !state) return;
    const preview = niGetUserSubPromptPreview();
    if (ta) ta.value = preview.text || '';
    if (state) state.textContent = preview.state || '';
}

function niBuildUserRoleBoundaryPrompt() {
    const cfg = niGetUserSubConfig();
    if (cfg.userSubEnabled) return '';
    const customPrompt = niGetUserSubCustomPrompt('boundary');
    return customPrompt !== null ? customPrompt : USER_SUB_BOUNDARY_PROMPT;
}

function niReplaceOutsideAngleTags(text, pattern, replacement) {
    return String(text).split(/(<[^>\n]*>)/g).map(part => {
        if (part.startsWith('<') && part.endsWith('>')) return part;
        return part.replace(pattern, replacement);
    }).join('');
}

// 替换目标自身包含的名字不能再替换。niGetUserSubstitutionNames 会带上 niCharPresenceTerms
// 派生的去姓短名（「凌小东」→「小东」），当用户 persona 名就是角色本人时，把「小东」换成
// 「凌小东」等于在原名前插一个姓，得到「凌凌小东」；结果又被写回聊天记录，下一轮再叠一次。
function niFilterUserSubNamesForReplacement(names, replacement) {
    const target = String(replacement || '');
    return names.filter(name => name && !target.includes(name));
}

// 收敛历史污染：修复前每轮都会多插一个姓前缀，存档里留下「凌凌小东」「凌凌凌凌小东」。
// 只折叠「替换目标的前缀连续重复 ≥2 次 + 该短名」这一种形态，正常叠词不会命中。
function niBuildUserSubRepeatFixes(names, replacement) {
    const target = String(replacement || '');
    const fixes = [];
    if (!target) return fixes;
    names.forEach(name => {
        if (!name || name === target || !target.endsWith(name)) return;
        const prefix = target.slice(0, target.length - name.length);
        if (!prefix) return;
        fixes.push(new RegExp(`(?:${niEscapeRegExp(prefix)}){2,}${niEscapeRegExp(name)}`, 'g'));
    });
    return fixes;
}

function niApplyUserSubstitution(text, replacement = niGetUserSubOutputName()) {
    if (typeof text !== 'string' || !text) return text;
    const allNames = niGetUserSubstitutionNames();
    if (!allNames.length) return text;
    const target = replacement || '<user>';
    let out = text;
    niBuildUserSubRepeatFixes(allNames, target).forEach(re => {
        out = niReplaceOutsideAngleTags(out, re, target);
    });
    const names = niFilterUserSubNamesForReplacement(allNames, target);
    if (!names.length) return out;
    // 单趟扫描。逐个名字多趟 replace 会让前一趟的产物被后一趟再次匹配，
    // 长名先替换也救不回来——短名仍会命中刚写进去的替换目标。
    const pattern = new RegExp(names.map(niEscapeRegExp).join('|'), 'g');
    return niReplaceOutsideAngleTags(out, pattern, target);
}

function niApplyUserSubstitutionToContent(content) {
    if (typeof content === 'string') return niApplyUserSubstitution(content);
    if (Array.isArray(content)) {
        content.forEach(part => {
            if (!part || typeof part !== 'object') return;
            if (typeof part.text === 'string') part.text = niApplyUserSubstitution(part.text);
            if (typeof part.content === 'string') part.content = niApplyUserSubstitution(part.content);
        });
    }
    return content;
}

function niShouldSkipUserSubRewriteContent(content) {
    const text = typeof content === 'string'
        ? content
        : (Array.isArray(content)
            ? content.map(part => typeof part?.text === 'string' ? part.text : (typeof part?.content === 'string' ? part.content : '')).join('\n')
            : '');
    return /\[(用户代入角色|用户代入强制映射|关于用户角色)\]/.test(text);
}

function niApplyUserSubstitutionToPromptMessages(messages) {
    if (!Array.isArray(messages) || !niGetUserSubstitutionNames().length) return;
    messages.forEach(msg => {
        if (!msg || typeof msg !== 'object') return;
        if (niShouldSkipUserSubRewriteContent(msg.content)) return;
        if (Object.prototype.hasOwnProperty.call(msg, 'content')) {
            msg.content = niApplyUserSubstitutionToContent(msg.content);
        }
        if (typeof msg.mes === 'string') msg.mes = niApplyUserSubstitution(msg.mes);
    });
}

function niFinalUserSubPromptRewrite(eventData) {
    if (eventData?.dryRun) return;
    if (extension_settings[EXT_NAME]?.pluginEnabled === false) return;
    niApplyUserSubstitutionToPromptMessages(eventData?.chat);
}

function niPostprocessUserSubMessage(messageId) {
    const cfg = niGetUserSubConfig();
    if (!cfg.userSubEnabled || !niGetUserSubstitutionNames().length) return;
    const id = Number(messageId);
    if (!Number.isFinite(id) || id < 0) return;
    try {
        const ctx = getContext?.();
        const msg = ctx?.chat?.[id];
        if (!msg || msg.is_user || typeof msg.mes !== 'string') return;
        const before = msg.mes;
        const after = niApplyUserSubstitution(before);
        if (after === before) return;
        msg.mes = after;
        const swipeId = Number.isFinite(Number(msg.swipe_id)) ? Number(msg.swipe_id) : 0;
        if (Array.isArray(msg.swipes) && msg.swipes[swipeId] === before) msg.swipes[swipeId] = after;
        const el = document.querySelector(`#chat .mes[mesid="${id}"] .mes_text`);
        if (el && typeof messageFormatting === 'function') {
            el.innerHTML = messageFormatting(after, msg.name, msg.is_system, msg.is_user, id, {}, false);
        }
        if (typeof ctx?.saveChat === 'function') ctx.saveChat();
    } catch (e) {
        console.warn('[NI] 用户代入回复替换失败:', e);
    }
}

function niUpdateVecOffBtn() {
    const btn = q('#ni-vec-off-btn');
    const cfg = extension_settings[EXT_NAME] || {};
    const vectorInjectionDisabled = niIsVectorInjectionDisabledByUser(cfg);
    const uiState = niResolveStageInjectionUiState({
        stageCount: S.stageMapN,
        stageStates: S.stageStates,
        stageVecDone: S.stageVecDone,
        vecDone: S.vecDone,
        vecInjDisabled: vectorInjectionDisabled,
    });
    niUpdateStageInjectionBudgetNote();
    // 无向量数据时隐藏按钮
    if (!uiState.hasAnyVector) {
        if (btn) btn.style.display = 'none';
        // 也隐藏补全按钮
        const fb = q('#ni-btn-vec-fill');
        if (fb && !S._vecFillVisible) fb.style.display = 'none';
        return;
    }
    if (!btn) {
        return;
    }
    // 顶部模式只跟随当前启用阶段，已关闭阶段残留的向量数据不应影响显示。
    btn.style.display = uiState.showVectorToggle ? '' : 'none';
    const disabled = vectorInjectionDisabled;
    btn.classList.toggle('active', disabled);
    btn.title = disabled ? '向量化注入已关闭（点击重新启用）' : '关闭向量化注入（有向量数据但暂不调用）';
    // 有向量数据时，异步检查是否有缺失块，有才显示补全按钮
    if (!S._vecRunning) niCheckFillBtnVisibility();
}

// 异步对比 IndexedDB 与应有块数，决定是否显示补全按钮
async function niCheckFillBtnVisibility() {
    const fillBtn = q('#ni-btn-vec-fill');
    if (!fillBtn || S._vecRunning) return;
    if (!canUseDerivedModules(S)) {
        fillBtn.style.display = 'none';
        return;
    }
    // 避免并发重复检查
    if (S._vecCheckPending) return;
    S._vecCheckPending = true;
    try {
        if (!niHasLoadedChunks()) {
            await niEnsureChunksLoaded();
        }
        // 读 IndexedDB 已有 key 集合
        const existing = await dbLoadByNovel();
        const existingKeys = new Set(existing.map(c => `s${c.stageIdx}_c${c.chunkIdx}`));

        // 重建完整 chunk 列表
        const stageBuckets = {};
        for (let i = 0; i < S.chunkStatus.length; i++) {
            if (S.chunkStatus[i] !== 'done') continue;
            const vecText = (S.chunkResults[i] && S.chunkResults[i].trim())
                ? S.chunkResults[i] : (S.chunks[i] || '');
            if (!vecText.trim()) continue;
            const assignedStages = getAssignedStagesForChunk(S, i);
            if (!assignedStages.length) continue;
            for (const si of assignedStages) {
                if (!stageBuckets[si]) stageBuckets[si] = [];
                const subChunks = splitText(vecText, 500);
                stageBuckets[si].push(...subChunks);
            }
        }

        // 有任何缺失就显示按钮，否则隐藏
        let hasMissing = false;
        outer: for (const [siStr, texts] of Object.entries(stageBuckets)) {
            const si = Number(siStr);
            for (let ci = 0; ci < texts.length; ci++) {
                if (!existingKeys.has(`s${si}_c${ci}`)) { hasMissing = true; break outer; }
            }
        }
        const fb = q('#ni-btn-vec-fill');
        S._vecFillVisible = hasMissing;
        if (fb && !S._vecRunning) fb.style.display = hasMissing ? 'flex' : 'none';
    } catch(e) {
        console.warn('[NI] niCheckFillBtnVisibility 失败:', e);
    } finally {
        S._vecCheckPending = false;
    }
}

const _apiQueue = new PersistedRateQueue({
    storageKey: `${EXT_NAME}:api-last-request-at`,
    getLimit: () => extension_settings[EXT_NAME]?.apiRateLimit,
});

// 向量化 API 限速队列
const _vecQueue = new PersistedRateQueue({
    storageKey: `${EXT_NAME}:vec-last-request-at`,
    getLimit: () => extension_settings[EXT_NAME]?.vecRateLimit,
});

// ============================================================
// 自动生成阶段标题和概括
// ============================================================
// 角色/阶段概括与清洗共用每分钟限速；实际并发由 apiConcurrency 和 ApiSemaphore 共同限制
async function niAcquireApiRateSlot(signal = null) {
    if (!signal) {
        await _apiQueue.acquire();
        return;
    }
    if (signal.aborted) throw new Error('请求已中止（超时或用户操作）');
    let onAbort = null;
    const abortPromise = new Promise((_, reject) => {
        onAbort = () => reject(new Error('请求已中止（超时或用户操作）'));
        signal.addEventListener('abort', onAbort, { once: true });
    });
    try {
        await Promise.race([_apiQueue.acquire(), abortPromise]);
    } finally {
        if (onAbort) signal.removeEventListener('abort', onAbort);
    }
    if (signal.aborted) throw new Error('请求已中止（超时或用户操作）');
}

// 手动触发：角色概括
// ============================================================
// Embedding API 调用
// ============================================================
const niVectorRecallService = createVectorRecallService({
    getSettings: () => extension_settings[EXT_NAME],
    getState: () => S,
    defaultSettings: DEFAULT_SETTINGS,
    dbLoadByNovel,
    cosineSim,
    isVectorRowCompatible,
    embeddingClient: { niRequestEmbeddings, embedText },
    onVectorQueryCompared: niHandleVectorQueryCompared,
    // v1.1.23：「不再召回」列表，选块前直接剔除命中的源段
    getExcludedRecalls: () => (Array.isArray(S.vecRecallExcluded) ? S.vecRecallExcluded : []),
});
const { recallRelevantWeighted, recallRelevant } = niVectorRecallService;
niInvalidateVectorRecallCache = niVectorRecallService.invalidateCache;

// ============================================================
// 向量召回
// ============================================================

// ============================================================
// 偏差分析
// ============================================================
// 世界设定模块
// ============================================================
const {
    niGetWorldCategories,
    niSaveWorldCategories,
    niRenderWorldSettings,
    niWorldToggleCat,
    niWorldToggleEdit,
    niWorldCallApi,
    niWorldGenOne,
    niWorldGenAll,
    niWorldAddCat,
    niWorldDeleteCat,
    niWorldSavePrompt,
    niGetDeviationChatRoot,
    niReadDeviationChatState,
    niSetDeviationSections,
    niGetDeviationSections,
    niGetDeviationGuideText,
    niSyncDeviationSectionInputs,
    niUpdateDeviationSectionsFromUI,
    niApplyDeviationState,
    niSaveDeviationChatState,
    niClearLegacyDeviationSettings,
    niReadLegacyDeviationState,
    niLoadDeviationStateFromChat,
    niMaybeMigrateLegacyDeviationToChat,
    niSaveDeviationGuideNow,
    niQueueDeviationGuideSave,
    niSyncDeviationResultUI,
    niTogglePreservedEditor,
    niDevButtonLabel,
    niDevAutoEvery,
    niDevRecentMessageLimit,
    niGetRenderedChatMessages,
    niGetCurrentChatMessages,
    niBuildChatRangeContext,
    niGetDevRetryRange,
    niSetDevProgress,
    niSetDevButtonState,
    niSetDevRetryButtonState,
    niSyncDevButtonLabel,
    niBuildDeviationPrompt,
    niGetEnabledDevStages,
    niBuildDevStageReference,
    niRunDev,
    niCurrentChatFloorCount,
    niNormalizeDevCoveredFloorToTotal,
    niResetDevAutoCounter,
    niNotifyDevAutoComplete,
    niDevAutoSkipMessage,
    niStyleSyncMode,
    niStylePopulateChunkSel,
    niGenerateStyle,
    niDevCoveredFloorFor,
    niMaybeAutoRunDev,
    niStartDevAutoCatchup,
    niBindDeviationAutoUpdateEvents,
    animateBar,
} = createGenerationController({
    S,
    extension_settings,
    EXT_NAME,
    DEFAULT_SETTINGS,
    q,
    getContext,
    niNormalizeDeviationSections,
    niBuildDeviationFactsContext,
    niBuildDeviationFactsContextText,
    niBuildDeviationFactsText,
    niBuildDeviationGuideFromSections,
    niParseDeviationGuideSections,
    niBuildDeviationSectionsFromAnalysis,
    niMergeDeviationSections,
    niNormalizeDeviationFacts,
    niNormalizeDeviationFactHistory,
    niReconcileDeviationFacts,
    niNormalizeDevRange,
    niDevRangeLabel,
    niDevRangeProgressLabel,
    niBuildDevChatEntriesText,
    niDevIsCountableMessage,
    niDevMessageFloor,
    niDevMessageMesId,
    niDevMessageRole,
    niDevMessageText,
    niMergeDevMessagesByFloor,
    niBoundIntValue,
    getNodesForStage,
    niMergeStageNodes,
    recallRelevant,
    niResolveVectorRecallStageScopes,
    niGetTbNodes,
    niTbGetInjectionNode,
    callCleanApi,
    niSaveSettings,
    saveSettingsDebounced,
    niServerSaveHeavy,
    eventSource,
    event_types,
    DEV_PROMPT,
    STYLE_PROMPT,
    NI_DEV_CURRENT_TEXT_LIMIT,
    NI_DEV_RECALL_TEXT_LIMIT,
    document,
    alert,
    toastr: globalThis.toastr,
    worldSettings: {
        state: S,
        query: q,
        escapeHtml: niEscHtml,
        saveSettings: niSaveSettings,
        canUseDerived: canUseDerivedModules,
        getAllPlots: getAllPlotsInStoryOrder,
        callApiSeq,
        alert: message => alert(message),
        prompt: (...args) => prompt(...args),
        confirm: message => confirm(message),
        logger: console,
        defaultCategories: WORLD_DEFAULT_CATEGORIES,
        extractPrompt: WORLD_EXTRACT_PROMPT,
        shrinkPrompt: WORLD_SHRINK_PROMPT,
        // 「参考世界书条目再生成」时，把勾选的条目作为参考带给 AI
        getLoreReference: () => {
            const cfg = extension_settings[EXT_NAME] || {};
            if (cfg.worldSourceMode !== NI_SOURCE_MODE_LORE_AI) return '';
            return niBuildWorldLoreText();
        },
        responseLength: WORLD_RESPONSE_LENGTH,
        lengthRetries: WORLD_LENGTH_RETRIES,
    },
});

Object.assign(window, {
    niRunDev,
    niWorldToggleCat,
    niWorldToggleEdit,
    niWorldGenOne,
    niWorldGenAll,
    niWorldAddCat,
    niWorldDeleteCat,
    niWorldSavePrompt,
});

// ============================================================
// 注入酒馆上下文
// ============================================================
function niRecallTextHasTerm(text, term) {
    const source = String(text || '').toLowerCase().replace(/\s+/g, '');
    const needle = String(term || '').trim().toLowerCase().replace(/\s+/g, '');
    return !!needle && source.includes(needle);
}

function niBuildVectorRecallKeywordTerms(texts, nodes = []) {
    const queryText = (Array.isArray(texts) ? texts : [])
        .map(text => String(text || ''))
        .join('\n');
    const terms = [];
    const add = term => {
        const value = String(term || '').trim();
        if (value.length < 2 || value.length > 32) return;
        if (niRecallTextHasTerm(queryText, value)) terms.push(value);
    };

    (S.characters || []).forEach(character => {
        add(character?.name);
        try {
            niCharPresenceTerms(character).forEach(add);
        } catch (_) {
            // 角色资料不完整时忽略关键词辅助，不影响语义召回。
        }
    });
    (Array.isArray(nodes) ? nodes : []).forEach(node => {
        add(node?.title);
        (Array.isArray(node?.branch_links) ? node.branch_links : []).forEach(add);
    });
    return [...new Set(terms)].sort((a, b) => b.length - a.length);
}

function niGetCurrentStageRecallNodes(scope) {
    const nodes = [];
    if (scope?.currentWindowStart == null || scope?.boundaryStageIdx == null) return nodes;
    for (let stageIdx = scope.currentWindowStart; stageIdx <= scope.boundaryStageIdx; stageIdx++) {
        nodes.push(...niMergeStageNodes(getNodesForStage(stageIdx)));
    }
    return nodes;
}

function niBuildCurrentStageNodeRecallQuery(scope, curTbNode) {
    if (curTbNode) {
        // 穿书模式只使用当前节点，不把当前节点之后的节点带入查询。
        return niBuildTbNodeVectorQuery(curTbNode);
    }
    const nodes = niGetCurrentStageRecallNodes(scope);
    return niBuildStageNodeVectorQuery(nodes, { maxNodes: 8, maxTextLength: 2600 });
}

// ============================================================
// 原著还原引擎（额外模式）：本地计算四种约束，随每轮注入发送
// ============================================================

/** 解析本轮「演到哪」：穿书模式用当前节点所属阶段，否则用参与注入的阶段中最靠前的。 */
function niResolveFidelityCurStage(plan) {
    const node = plan?.curTbNode;
    const nodeStage = Number(node?.stageIdx ?? node?.stage ?? NaN);
    if (Number.isFinite(nodeStage) && nodeStage > 0) return nodeStage;
    const stages = Array.isArray(plan?.directStageInjectionStages)
        ? plan.directStageInjectionStages.map(Number).filter(n => Number.isFinite(n) && n > 0)
        : [];
    if (stages.length) return Math.min(...stages);
    return 0;
}

/** 读取前作遗产包：JSON 或自由文本，解析失败返回 null。 */
function niGetCurrentPrequelPack(cfg = extension_settings[EXT_NAME] || {}) {
    const raw = String(cfg.prequelText || '').trim();
    if (!raw) return null;
    try { return niNormalizePrequelPack(raw); } catch (_) { return null; }
}

async function onPromptReady(eventData) {
    if (eventData?.dryRun) return;
    // 插件总开关
    if (extension_settings[EXT_NAME]?.pluginEnabled === false) return;

    const cfg = extension_settings[EXT_NAME];

    // 获取 setExtensionPrompt 一次供后续使用
    let setExtensionPrompt;
    try {
        ({ setExtensionPrompt } = await import('/script.js'));
    } catch (e) {
        console.warn('[NI] 无法导入 setExtensionPrompt:', e);
    }

    // 辅助：执行注入，失败则降级到追加 system 消息
    function doInject(key, content, pos, depth, role, opts = {}) {
        if (opts.applyUserSub !== false) content = niApplyUserSubstitution(content);
        if (!content.trim()) return;
        niInjRecAdd(key, content, pos, depth, role, { note: opts.note, tokens: opts.tokens, tokenBudget: opts.tokenBudget });
        if (eventData?.chat && Array.isArray(eventData.chat)) {
            niInsertIntoEventChat(eventData.chat, content, pos, depth, role);
        } else if (setExtensionPrompt) {
            setExtensionPrompt(key, content, pos, depth, true, role);
        }
    }

    const userSubIdentityPrompt = niBuildUserSubIdentityPrompt();
    if (userSubIdentityPrompt) {
        doInject(`${EXT_NAME}_user_sub`, userSubIdentityPrompt, 0, 0, 0, { applyUserSub: false });
    }
    const userRoleBoundaryPrompt = niBuildUserRoleBoundaryPrompt();
    if (userRoleBoundaryPrompt) {
        doInject(`${EXT_NAME}_user_role_boundary`, userRoleBoundaryPrompt, 0, 0, 0, { applyUserSub: false });
    }
    const playModePrompt = niBuildPlayModePrompt(cfg?.playMode, cfg?.playModeCustomPrompt);
    if (playModePrompt) {
        doInject(`${EXT_NAME}_play_mode`, playModePrompt, 0, 0, 0, { applyUserSub: false });
    }

    const ctx = getContext();
    const chat = ctx?.chat || [];
    if (!chat.length) return;
    niLoadDeviationStateFromChat({ allowLegacyMigration: false, collapsed: true, syncUI: false });

    // 读取各自的注入配置
    const vecPos   = cfg.vecInjPos   ?? DEFAULT_SETTINGS.vecInjPos;
    const vecDepth = cfg.injDepth    ?? DEFAULT_SETTINGS.injDepth;
    const vecRole  = cfg.vecInjRole  ?? DEFAULT_SETTINGS.vecInjRole;
    const charPos  = cfg.charInjPos  ?? DEFAULT_SETTINGS.charInjPos;
    const charDepth= cfg.charInjDepth?? DEFAULT_SETTINGS.charInjDepth;
    const charRole = cfg.charInjRole ?? DEFAULT_SETTINGS.charInjRole;
    const plotPos  = cfg.plotInjPos  ?? DEFAULT_SETTINGS.plotInjPos;
    const plotDepth= cfg.plotInjDepth?? DEFAULT_SETTINGS.plotInjDepth;
    const plotRole = cfg.plotInjRole ?? DEFAULT_SETTINGS.plotInjRole;

    // 分离向量召回与普通直注，并统一解析穿书模式下真正会参与本轮的阶段。
    const stageInjectionPlan = niResolveStageInjectionExecutionPlan(cfg);
    const {
        enabledStages,
        vectorInjectionDisabled,
        curTbNode,
        vectorRecallScope,
        directStageInjectionStages,
    } = stageInjectionPlan;

    // ①′ 原著还原引擎：总开关开启时，本地计算四种约束注入（不调用 API）
    if (cfg.fidelityEnabled === true) {
        const fidCurStage = niResolveFidelityCurStage(stageInjectionPlan);
        const fidPrequelPack = niGetCurrentPrequelPack(cfg);
        // 前作遗产账本：已发生的不可逆前史（写系列第二部时用）
        const fidPrequelText = niBuildPrequelInjectionText(fidPrequelPack);
        if (fidPrequelText) doInject(`${EXT_NAME}_prequel`, fidPrequelText, 2, 0, 0);
        // 核心关系网：人物彼此早已相识，防把老熟人演成初见
        const fidRelText = cfg.fidRelGraphEnabled === false ? '' : niBuildGlobalRelationGraphText(S, fidCurStage, {
            maxEdges: 18,
            prequelPack: fidPrequelPack,
            customText: String(cfg.relGraphCustom || ''),
        });
        if (fidRelText) doInject(`${EXT_NAME}_relgraph`, fidRelText, 2, 0, 0);
        // 当前时空坐标 + 伏笔雷达：跟随剧情推进，注入浅层（depth 1）
        const fidNode = curTbNode || null;
        const fidSpacetimeText = niBuildSpacetimeAnchorText(S, fidCurStage, fidNode);
        if (fidSpacetimeText) doInject(`${EXT_NAME}_spacetime`, fidSpacetimeText, 1, 1, 0);
        if (cfg.fidForeshadowEnabled !== false) {
            const fidFsText = niBuildForeshadowInjectionText(S, fidCurStage, {
                maxItems: 4,
                prequelPack: fidPrequelPack,
            });
            if (fidFsText) doInject(`${EXT_NAME}_foreshadow`, fidFsText, 1, 1, 0);
        }
        // 名场面原文节选：当前节点是 pivot/星标时，附一段原著原文供参考笔触
        const fidIsPivotNode = !!(fidNode && (
            fidNode.type === 'pivot' || fidNode._type === 'pivot' || fidNode.starred === true
        ));
        if (cfg.fidPivotProseEnabled !== false && fidIsPivotNode) {
            try { await niEnsureChunksLoaded(); } catch (_) { /* 读不到原文就跳过 */ }
            const fidPivotText = niExtractPivotProseSlice(S, fidNode, { maxChars: 750 });
            if (fidPivotText) doInject(`${EXT_NAME}_pivot_prose`, fidPivotText, 1, 1, 0);
        }
    }

    // ① 向量块注入
    if (!vectorInjectionDisabled && (
        vectorRecallScope.currentStages.length || vectorRecallScope.historicalStages.length
    )) {
        const nodeRecallContext = curTbNode
            ? niBuildTbLightRecallContext(curTbNode, { nodes: getAllPlotsInStoryOrder(S) })
            : null;
        const spoilerGateOn = extension_settings[EXT_NAME]?.tbSpoilerGate !== false;
        const lightRecallContext = (extension_settings[EXT_NAME]?.tbLightRecallMode || spoilerGateOn)
            ? nodeRecallContext
            : null;
        const nodeContext = niBuildCurrentStageNodeRecallQuery(vectorRecallScope, curTbNode);

        // 按用户设置取消息条数；各条消息单独提取后加权召回
        const msgTag    = (extension_settings[EXT_NAME]?.vecMsgTag || '').trim();
        const msgCount  = extension_settings[EXT_NAME]?.vecMsgCount ?? DEFAULT_SETTINGS.vecMsgCount;
        const recentMsgs = niSelectRecentVectorMessageTexts(chat, msgCount, msgTag);

        // 构造加权 queries：最新条权重1.0，每往前一条×0.5
        // nodeContext 拼入最新一条
        const weightedQueries = niBuildWeightedVectorQueries(recentMsgs, { nodeContext });
        const keywordTerms = niBuildVectorRecallKeywordTerms(
            weightedQueries.map(query => query.text),
            niGetCurrentStageRecallNodes(vectorRecallScope),
        );

        if (weightedQueries.length) {
            try {
                // v1.1.23：召回分数分解（语义 / 关键词 / 邻近），透传到注入页「召回」插页
                const recallDebug = {};
                const recallText = await recallRelevantWeighted(weightedQueries, vectorRecallScope.currentStages, {
                    lightRecallContext,
                    nodeRecallContext,
                    historicalStages: vectorRecallScope.historicalStages,
                    historyTopK: 2,
                    splitSections: true,
                    keywordTerms,
                    recallDebug,
                    // 非穿书模式没有当前节点可锚定，让召回自己从得分分布反推当前阶段。
                    inferAnchorStage: !curTbNode,
                });
                if (recallText.trim()) {
                    const vecContent = `[小说原著相关片段·向量召回]\n${recallText}\n[/小说原著相关片段·向量召回]`;
                    doInject(`${EXT_NAME}_vec`, vecContent, vecPos, vecDepth, vecRole);
                    niShowVecRecall(recallText, {
                        msgCount: recentMsgs.length,
                        nodeTitle: curTbNode?.title || '',
                        keywords: keywordTerms,
                        debug: recallDebug,
                    });
                }
            } catch (e) { console.warn('[NI] 向量召回失败:', e); }
        }
    }

    // ② 阶段剧情注入
    if (directStageInjectionStages.length) {
        const maxTokens = niNormalizeRawInjectionMaxTokens(
            cfg.plotInjMaxTokens,
            DEFAULT_SETTINGS.plotInjMaxTokens,
        );
        const result = niBuildStageInjectionPayloadForPlan(stageInjectionPlan, cfg);

        if (result.content) {
            doInject(`${EXT_NAME}_plot`, result.content, plotPos, plotDepth, plotRole);
        }
        niUpdateStageInjectionBudgetNote(result, { visible: true });
        if (result.omittedStages.length || result.truncated) {
            console.info('[NI] 未向量阶段注入已按 Token 上限裁剪:', {
                maxTokens,
                injectedDetailStages: result.detailStages,
                injectedSummaryStages: result.summaryStages,
                omittedStages: result.omittedStages.length,
                truncated: result.truncated,
            });
        }
    } else {
        niUpdateStageInjectionBudgetNote(null, { visible: false });
    }

    // ③ 角色人设注入
    const charLines = [];
    if (S.characters.length) {
        const userSubCfg = niGetUserSubConfig();
        S.characters.forEach((c, idx) => {
            if (!c.name) return;
            if (c.enabled === false) return;
            if (niIsUserSubReplaceSelectedChar(idx, userSubCfg)) return;
            const isUserSubPlayChar = niIsUserSubSelectedChar(idx, userSubCfg) && niIsUserSubPlayMode(userSubCfg);
            const lines = isUserSubPlayChar
                ? [`[用户扮演原著角色资料：<user>（原著角色：${c.name}；${c.role || '其他'}）]`]
                : [`[原著角色NPC：${c.name}（${c.role || '其他'}）]`];
            const showRaw = c.showRaw !== false;
            const showAi  = niGetCharAiShowEnabled(idx);
            const aiProfile = niGetCharAiProfile(idx);
            if (showAi && aiProfile) {
                if (typeof aiProfile === 'object') {
                    const p = aiProfile;
                    if (p.identity)    lines.push(`身份：${p.identity}`);
                    if (p.appearance)  lines.push(`外貌：${p.appearance}`);
                    if (p.personality) lines.push(`性格：${p.personality}`);
                    if (p.relations)   lines.push(`关系：${p.relations}`);
                } else {
                    lines.push(aiProfile);
                }
            } else if (showRaw) {
                if (c.identity)    lines.push(`身份：${c.identity}`);
                if (c.appearance)  lines.push(`外貌：${c.appearance}`);
                if (c.personality) lines.push(`性格：${c.personality}`);
                if (c.relations)   lines.push(`关系：${c.relations}`);
            }
            // 原著还原·原声台词：零费用，从清洗文本里抓 2-3 句标志性对白，拉升角色神韵
            if (cfg.fidVoiceEnabled === true) {
                const voiceLines = niExtractCharacterVoiceLines(S, c, { maxLines: 3, maxTotalChars: 130 });
                if (voiceLines.length) lines.push(`原声台词：${voiceLines.join(' / ')}`);
            }
            if (lines.length > 1) charLines.push(lines.join('\n'));
        });
    }
    if (charLines.length) {
        const userSubCfg = niGetUserSubConfig();
        const charIntro = userSubCfg.userSubEnabled
            ? (niIsUserSubPlayMode(userSubCfg)
                ? '说明：以下为原著角色资料。标记为“用户扮演原著角色资料：<user>”的条目属于 <user> 的既有身份与人物基础，不是独立NPC；其他角色仍作为NPC演绎。'
                : '说明：以下为原著角色NPC资料。已由“用户代入角色”映射到 <user> 的原著角色不会在此处作为独立NPC发送；其他角色仍作为NPC演绎。')
            : '说明：以下原著角色默认作为故事中的独立NPC处理，不默认等同于 <user>；不要把原著角色经历、剧情事件、身份关系或原著角色曾经做出的选择自动映射到 <user>。';
        const charContent = niMergeSourceTexts({
            extText: `[原著角色人设]\n${charIntro}\n\n${charLines.join('\n\n')}\n[/原著角色人设]`,
            loreText: niBuildCharLoreText(),
            mode: cfg.charSourceMode,
        });
        doInject(`${EXT_NAME}_char`, charContent, charPos, charDepth, charRole);
    }
    // 来源为「直接使用角色卡世界书」时不注入：酒馆自己已经注入这些条目

    // ④ 世界设定注入
    const worldPos   = cfg.worldInjPos   ?? DEFAULT_SETTINGS.worldInjPos;
    const worldDepth = cfg.worldInjDepth ?? DEFAULT_SETTINGS.worldInjDepth;
    const worldRole  = cfg.worldInjRole  ?? DEFAULT_SETTINGS.worldInjRole;
    const worldExtContent = niBuildWorldInjectionText(niGetWorldCategories());
    const worldContent = niMergeSourceTexts({
        extText: worldExtContent,
        loreText: niBuildWorldLoreText(),
        mode: cfg.worldSourceMode,
    });
    if (worldContent) {
        doInject(`${EXT_NAME}_world`, worldContent, worldPos, worldDepth, worldRole);
    }

    // ── 偏差注入 ──
    const devPlan = niPlanDeviationInjection(cfg);
    if (devPlan?.wrapped) {
        S.deviationGuide = devPlan.fullText;
        const devPos   = cfg.devInjPos   ?? DEFAULT_SETTINGS.devInjPos;
        const devDepth = cfg.devInjDepth ?? DEFAULT_SETTINGS.devInjDepth;
        const devRole  = cfg.devInjRole  ?? DEFAULT_SETTINGS.devInjRole;
        doInject(`${EXT_NAME}_dev`, devPlan.wrapped, devPos, devDepth, devRole, {
            note: devPlan.truncated ? devPlan.note : '',
            tokens: devPlan.estimatedTokens,
            tokenBudget: devPlan.maxTokens,
        });
    }

    // ── 文风注入 ──
    // 文风来源为「直接使用世界书 / 预设条目」时不注入：这些条目酒馆本身已经注入
    const styleIsDirect = cfg.styleSourceMode === 'direct';
    const styleExtGuide = styleIsDirect ? '' : (q('#ni-style-result')?.value || S.styleGuide || '').trim();
    const styleGuide = styleIsDirect ? '' : (styleExtGuide ? `[文风执行指南]\n${styleExtGuide}\n[/文风执行指南]` : '');
    if (styleGuide) {
        const stylePos   = cfg.styleInjPos   ?? DEFAULT_SETTINGS.styleInjPos;
        const styleDepth = cfg.styleInjDepth ?? DEFAULT_SETTINGS.styleInjDepth;
        const styleRole  = cfg.styleInjRole  ?? DEFAULT_SETTINGS.styleInjRole;
        doInject(`${EXT_NAME}_style`, styleGuide, stylePos, styleDepth, styleRole);
    }

}

// 拉取模型列表
// ============================================================
async function fetchModels(urlInputId, keyInputId, selectId, textInputId) {
    const url = q(`#${urlInputId}`)?.value?.trim();
    const key = q(`#${keyInputId}`)?.value?.trim();
    const btn = q(`#${textInputId === 'ni-clean-model' ? 'ni-clean-fetch-models' : 'ni-vec-fetch-models'}`);
    await niLoadModelList({
        url,
        key,
        showAlert: alert,
        setBusy: busy => {
            if (!btn) return;
            btn.disabled = busy;
            btn.querySelector('i').className = busy ? 'ti ti-loader' : 'ti ti-refresh';
        },
        onModels: models => {
            niApplyModelListToControls({
                models,
                selectElement: q(`#${selectId}`),
                textInputElement: q(`#${textInputId}`),
                escapeAttribute: niEscAttr,
                escapeHtml: niEscHtml,
                onSelected: value => {
                    const cfg = extension_settings[EXT_NAME];
                    if (textInputId === 'ni-clean-model') cfg.cleanModel = value;
                    else if (textInputId === 'ni-vec-model') {
                        cfg.vecModel = value;
                        niRefreshCurrentVectorSourceHint().catch(e => console.warn('[NI] 刷新向量来源提示失败:', e));
                    }
                    niSaveSettings();
                },
            });
        },
    });
}

// ============================================================
// 处理 Tab — 文风模块
// ============================================================

/** 根据模式切换 UI 显隐*/
const niThemeEditor = createThemeEditor({
    EXT_NAME,
    DEFAULT_SETTINGS,
    extension_settings,
    q,
    sv,
    niEscAttr,
    niEscHtml,
    saveSettingsDebounced,
    refreshStatusbar: draft => {
        if (typeof niRefreshStorybarTheme === 'function') niRefreshStorybarTheme(draft);
    },
});

function niApplyCurrentTheme() {
    niThemeEditor.applyCurrentTheme();
}

function niSyncThemeUI() {
    niThemeEditor.syncUI();
}

// ============================================================
// 设置 Tab — 插件总开关
// ============================================================
function niSyncPluginToggleUI() {
    const cfg = extension_settings[EXT_NAME] || {};
    const enabled = cfg.pluginEnabled !== false;
    const chk = q('#ni-plugin-chk');
    const stateLabel = q('#ni-plugin-state');
    const hint = q('#ni-plugin-disabled-hint');
    const row = q('#ni-plugin-switch-row');
    if (chk) chk.checked = enabled;
    if (stateLabel) stateLabel.textContent = enabled ? '开' : '关';
    if (hint) hint.style.display = enabled ? 'none' : 'inline-flex';
    if (row) row.classList.toggle('ni-switch-off', !enabled);
    const autoSaveChk = q('#ni-autosave-chk');
    if (autoSaveChk) autoSaveChk.checked = cfg.autoSaveEnabled === true;
}

function niSyncTransBookToggleUI() {
    const cfg = extension_settings[EXT_NAME] || {};
    const enabled = !!cfg.transBookMode;
    const chk = q('#ni-tb-chk');
    const stateTxt = q('#ni-tb-state');
    if (chk) chk.checked = enabled;
    if (stateTxt) stateTxt.textContent = enabled ? '开' : '关';
    // 与插件总开关 (#ni-plugin-switch-row) 相同的显隐驱动：模板上默认带 ni-switch-off，
    // 仅在开启时移除该类。样式表按 .ni-switch-off 定义，无需新增 ni-switch-on 类。
    q('#ni-tb-switch-row')?.classList.toggle('ni-switch-off', !enabled);
}

function niSetTransBookMode(enabled) {
    const cfg = extension_settings[EXT_NAME];
    cfg.transBookMode = !!enabled;
    niSyncTransBookToggleUI();
    niUpdateStageInjectionBudgetNote();
    if (enabled) {
        setTimeout(() => { niTbLoadState(); niTbRenderStoryBar(); }, 0);
    } else {
        document.getElementById('ni-storybar')?.remove();
    }
    if (typeof window.niPopSyncVisibility === 'function') window.niPopSyncVisibility();
}

function niTogglePlugin() {
    const cfg = extension_settings[EXT_NAME];
    const chk = q('#ni-plugin-chk');
    const enabled = chk ? chk.checked : cfg.pluginEnabled === false;
    cfg.pluginEnabled = enabled;
    if (!enabled) {
        cfg.tbRestoreAfterPluginEnable = !!cfg.transBookMode;
        niSetTransBookMode(false);
    } else if (cfg.tbRestoreAfterPluginEnable) {
        niSetTransBookMode(true);
        cfg.tbRestoreAfterPluginEnable = false;
    }
    niSyncPluginToggleUI();
    niSaveSettings();
    niSyncRoleplayToDepth();
}
window.niTogglePlugin = niTogglePlugin;

jQuery(async () => {

    // ── 动态注入小说库书卡样式─────
    {
        let s = document.getElementById('ni-book-grid-style');
        if (!s) { s = document.createElement('style'); s.id = 'ni-book-grid-style'; document.head.appendChild(s); }
        s.textContent = `
.ni-book-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-top:4px;align-items:start}
.ni-book-card{border:1.5px solid #aaa !important;border-radius:var(--border-radius-md);background:var(--color-background-secondary);padding:10px 10px 8px;cursor:default;transition:border-color .15s;display:flex;flex-direction:column}
.ni-book-card:hover{border-color:#888 !important}
.ni-book-card-active{border-color:rgba(160,68,94,.8)!important}
.ni-book-card-accent{height:3px;border-radius:2px;margin-bottom:9px;opacity:.56}
.ni-book-card-name-row{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:6px}
.ni-book-card-name{font-size:12px;font-weight:500;color:var(--color-text-primary);line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;margin-bottom:0}
.ni-book-card-footer{display:flex;align-items:center;justify-content:flex-end;padding-top:3px;border-top:none;margin-top:auto}
.ni-book-card-pill{font-size:10px;padding:2px 5px;border-radius:999px;background:var(--ni-primary-alpha-12, rgba(160,68,94,.12));color:var(--ni-primary, #A0445E);font-weight:500;white-space:nowrap;flex-shrink:0}
.ni-book-card-acts{display:flex;gap:2px}
.ni-book-card-btn{width:22px;height:22px;border-radius:4px;border:none;background:transparent;color:var(--color-text-tertiary);cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:12px;transition:background .12s,color .12s}
.ni-book-card-btn:hover{background:var(--color-background-primary);color:var(--color-text-secondary)}
.ni-book-card-del:hover{color:rgba(192,57,43,.9)!important}
        `;
    }

    // ── 动态注入世界设定样式─────────
    {
        let ws = document.getElementById('ni-world-override-style');
        if (!ws) { ws = document.createElement('style'); ws.id = 'ni-world-override-style'; document.head.appendChild(ws); }
        ws.textContent = `
#ni-world-card{border:.5px solid var(--color-border-tertiary)!important;box-shadow:none!important;padding:8px 13px!important}
.ni-world-add-cat{margin-top:10px!important;width:100%!important;background:none!important;border:none!important;box-shadow:none!important;border-radius:0!important;padding:6px 0!important;cursor:pointer!important;color:var(--color-text-tertiary)!important;font-size:11px!important;display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;gap:4px!important;min-height:unset!important;height:auto!important;margin-left:0!important;text-transform:none!important}
.ni-world-add-cat:hover{color:var(--ni-primary, #A0445E)!important;background:none!important}
.ni-world-gen-row{margin-bottom:8px!important;display:flex!important;justify-content:flex-end!important}
.ni-world-gen-all-btn{display:inline-flex!important;align-items:center!important;gap:4px!important;font-size:11px!important;font-weight:500!important;color:var(--ni-primary-focus, #B8336A)!important;border:0.5px solid var(--ni-primary-border-strong, #f4c0d1)!important;border-radius:4px!important;padding:2px 8px!important;background:transparent!important;cursor:pointer!important;white-space:nowrap!important;width:auto!important;min-height:unset!important;height:auto!important;margin:0!important;box-shadow:none!important;text-transform:none!important;letter-spacing:0!important}
.ni-world-gen-all-btn:hover{background:var(--ni-primary-soft-2, #fbeaf0)!important}
.ni-world-gen-all-btn i{font-size:12px!important}
.ni-world-regen,.ni-world-edit{background:none!important;border:none!important;box-shadow:none!important;border-radius:3px!important;padding:2px 5px!important;cursor:pointer!important;color:var(--color-text-tertiary)!important;font-size:11px!important;display:inline-flex!important;align-items:center!important;gap:3px!important;white-space:nowrap!important;width:auto!important;min-height:unset!important;height:auto!important;margin:0!important;font-weight:400!important;text-transform:none!important}
.ni-world-regen:hover,.ni-world-edit:hover{color:var(--ni-primary, #A0445E)!important;background:none!important}
.ni-world-regen:disabled{opacity:.4!important;pointer-events:none!important}
.ni-world-toggle{background:none!important;border:none!important;box-shadow:none!important;border-radius:3px!important;padding:2px 4px!important;cursor:pointer!important;color:var(--color-text-tertiary)!important;font-size:13px!important;line-height:1!important;display:inline-flex!important;align-items:center!important;flex-shrink:0!important;opacity:0.5!important;width:auto!important;min-height:unset!important;height:auto!important;margin:0!important}
.ni-world-toggle.on{color:var(--ni-primary, #A0445E)!important;opacity:1!important}
.ni-world-toggle:hover{opacity:1!important}
        `;
    }

    // ── 顶栏 Drawer───────────
    const settingsHtml = await renderExtensionTemplateAsync(EXT_FOLDER, 'template');

    // 插入顶栏抽屉
    const drawerHtml = `
      <div id="ni_drawer" class="drawer">
        <div class="drawer-toggle">
          <div id="ni_drawer_icon"
               class="drawer-icon fa-solid fa-book-open fa-fw closedIcon interactable"
               title="Novel Injector - 小说注入"
               tabindex="0">
          </div>
        </div>
        <div id="ni_drawer_content" class="drawer-content closedDrawer" style="padding:0;">
          ${settingsHtml}
        </div>
      </div>`;

    // 插入到扩展按钮之前
    const extensionsBtn = document.querySelector('.drawer-icon.fa-solid.fa-cubes');
    const extensionsDrawer = extensionsBtn?.closest('.drawer');
    if (extensionsDrawer) {
        extensionsDrawer.before($(drawerHtml)[0]);
    } else {
        // fallback：跟在已有插件抽屉最后，或扩展按钮后
        const existingDrawers = $('#extensions-settings-button').nextAll('.drawer');
        if (existingDrawers.length) {
            existingDrawers.last().after(drawerHtml);
        } else {
            $('#extensions-settings-button').after(drawerHtml);
        }
    }
    niBindTopbarIconToggleHandlers();

    // ── 底栏防吞：按抽屉实际位置动态计算 .ni-app 高度，保证底部六个页签始终完整可见 ──
    let _niHeightRaf = 0;
    function niSyncAppHeight() {
        const app = document.getElementById('ni-app');
        if (!app) return;
        const rect = app.getBoundingClientRect();
        if (!rect || (rect.width <= 0 && rect.height <= 0)) return;
        const available = window.innerHeight - rect.top - 12;
        const h = Math.max(420, Math.floor(available));
        app.style.minHeight = '420px';
        app.style.height = h + 'px';
    }
    function niSyncAppHeightSoon() {
        if (_niHeightRaf) return;
        _niHeightRaf = requestAnimationFrame(() => { _niHeightRaf = 0; niSyncAppHeight(); });
    }
    // 外层设置面板滚动 / 窗口缩放 / 抽屉展开（尺寸变化）都会触发重算
    document.addEventListener('scroll', niSyncAppHeightSoon, true);
    window.addEventListener('resize', niSyncAppHeightSoon);
    if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(() => niSyncAppHeightSoon());
        ro.observe(document.getElementById('ni-app'));
    }
    niSyncAppHeightSoon();

    // ── 在 template 插入 DOM 后，立即将 FAB/popup 挂到 body ──
    if (typeof window.niPopBootstrap === 'function') {
        window.niPopBootstrap();
    }

    // 绑定图标点击
    let _niNavbarClick = null;
    try {
        const scriptModule = await import('/script.js');
        if (scriptModule.doNavbarIconClick) _niNavbarClick = scriptModule.doNavbarIconClick;
    } catch (_) {}

    const niToggle = $('#ni_drawer .drawer-toggle');
    if (typeof _niNavbarClick === 'function') {
        // 新版酒馆：直接把整个 toggle div 的点击交给酒馆处理
        niToggle.on('click', _niNavbarClick);
        niToggle.on('click', () => setTimeout(() => { niPlayAppOpenAnimation(); niSyncAppHeightSoon(); }, 30));
    } else {
        // 旧版酒馆：手动开关
        $('#ni_drawer_content').attr('data-slide-toggle', 'hidden').css('display', 'none');
        niToggle.on('click', function () {
            const icon    = $('#ni_drawer_icon');
            const content = $('#ni_drawer_content');
            if (icon.hasClass('closedIcon')) {
                // 关闭其他已打开的 drawer
                $('.openDrawer').not('#ni_drawer_content').not('.pinnedOpen')
                    .removeClass('openDrawer').addClass('closedDrawer').hide();
                $('.openIcon').not('#ni_drawer_icon').not('.drawerPinnedOpen')
                    .removeClass('openIcon').addClass('closedIcon');
                icon.removeClass('closedIcon').addClass('openIcon');
                content.removeClass('closedDrawer').addClass('openDrawer').css('display', '');
                niPlayAppOpenAnimation();
                niSyncAppHeightSoon();
            } else {
                icon.removeClass('openIcon').addClass('closedIcon');
                content.removeClass('openDrawer').addClass('closedDrawer').css('display', 'none');
            }
        });
    }

    // ── 用 jQuery 事件绑定替代模板中的 inline handlers ──────────
    const $app = $('#ni-app');
    q('#ni-fi')?.setAttribute('accept', NI_UPLOAD_ACCEPT);
    q('#ni-u-label') && (q('#ni-u-label').textContent = NI_UPLOAD_LABEL);
    q('#ni-u-hint') && (q('#ni-u-hint').textContent = NI_UPLOAD_HINT);

    // 上传区点击 / 拖拽
    $app.on('click', '#ni-uz', () => document.getElementById('ni-fi').click());
    // 上传区接管拖拽，避免冒泡到酒馆 body 上的角色卡导入器。
    $app.on('dragover', '#ni-uz', e => {
        e.preventDefault();
        e.stopPropagation();
    });
    $app.on('drop', '#ni-uz', e => {
        e.preventDefault();
        e.stopPropagation();
        niOnDrop(e.originalEvent);
    });
    $app.on('change', '#ni-fi', function() { niOnFile(this); });

    // 清洗区按钮
    $app.on('click', '#ni-clean-cfg-btn', () => niTogglePanel('ni-clean-api', 'ni-clean-cfg-btn'));
    niBindApiProfileControls($app);
    niRenderApiProfileSelects();
    $app.on('click', '#ni-prompt-btn', () => niTogglePrompt());
    $app.on('click', '#ni-btn-clean', () => niHandleCleanButtonClick(true));
    $app.on('contextmenu', '#ni-btn-clean', e => {
        e.preventDefault();
        niHandleCleanButtonClick(false);
    });
    $app.on('click', '#ni-btn-retry', () => niHandleCleanButtonClick(false));
    $app.on('click', '#ni-btn-skip',  () => niSkipChunk());
    $app.on('click', '#ni-btn-pause', () => niPauseClean());
    $app.on('click', '.ni-chunk-run-btn', function() {
        const i = parseInt(this.dataset.chunkIdx);
        if (!isNaN(i)) niRunSingleChunk(i);
    });
    $app.on('click', '.ni-chunk-preview-btn', function() {
        const i = Number(this.dataset.chunkIdx);
        if (Number.isInteger(i) && i >= 0) niCleanRequestView.showPreview(i);
    });
    $app.on('input change', '#ni-clean-api input, #ni-clean-api select, #ni-pt-content, #ni-global-pb input, #ni-global-pb select, #ni-global-pb textarea, [id^="ni-global-head-inj-"], [id^="ni-global-tail-inj-"]', () => niCleanRequestView.invalidatePreview());
    $app.on('click', '#ni-pt-reset, #ni-global-pt-reset, #ni-global-tail-pt-reset, #ni-stream-btn', () => niCleanRequestView.invalidatePreview());
    $app.on('input', '#ni-chunk-kb', () => niOnKbChange());
    $app.on('input', '#ni-api-timeout', () => niSaveSettings());
    $app.on('input', '#ni-rate-limit',   () => niSaveSettings());
    $app.on('input', '#ni-api-concurrency', () => niSaveSettings());
    $app.on('input', '#ni-vec-rate-limit', () => niSaveSettings());
    $app.on('input', '#ni-vec-concurrency', () => niSaveSettings());
    $app.on('change', '#ni-vec-batch-size', () => niSaveSettings());

    // 流式开关
    $app.on('change', '#ni-clean-stream', function() {
        niSaveSettings();
    });
    // 自动续跑清洗开关
    $app.on('click', '#ni-clean-auto-resume-btn', function() {
        const cb = q('#ni-clean-auto-resume');
        const pill = q('#ni-clean-auto-resume-pill');
        if (!cb) return;
        cb.checked = !cb.checked;
        if (pill) pill.textContent = cb.checked ? '开' : '关';
        niSaveSettings();
    });
    $app.on('click', '#ni-clean-done-close', () => {
        const modal = q('#ni-clean-done-modal');
        if (modal) modal.style.display = 'none';
    });
    $app.on('click', '#ni-clean-done-modal', function(e) {
        if (e.target === this) this.style.display = 'none';
    });
    $app.on('click', '#ni-stream-btn', function() {
        const cb = q('#ni-clean-stream');
        const pill = q('#ni-stream-pill');
        if (!cb) return;
        cb.checked = !cb.checked;
        if (pill) pill.textContent = cb.checked ? '开' : '关';
        niSaveSettings();
    });

    // 提示词编辑 & 重置
    $app.on('input', '#ni-pt-content', () => niSaveSettings());
    $app.on('click', '#ni-pt-reset', () => {
        const el = q('#ni-pt-content');
        if (el) {
            el.value = CLEAN_PROMPT;
            niSaveSettings();
        }
    });

    // 演绎提示词面板
    $app.on('click', '#ni-stage-prompt-btn', () => niToggleStagePrompt());
    $app.on('click', '#ni-vec-off-btn', () => {
        const cfg = extension_settings[EXT_NAME];
        niSetVectorInjectionDisabledByUser(cfg, !niIsVectorInjectionDisabledByUser(cfg));
        niSaveSettings();
        niUpdateVecOffBtn();
    });

    // 开关：启用/禁用演绎提示词
    $app.on('change', '#ni-stage-pt-enabled', () => {
        const enabled = q('#ni-stage-pt-enabled')?.checked ?? true;
        if (!extension_settings[EXT_NAME]) extension_settings[EXT_NAME] = {};
        extension_settings[EXT_NAME].roleplayEnabled = enabled;
        niSaveSettings();
        niSyncRoleplayToDepth();
    });

    // 内容变更：自动保存并同步到 depth_prompt_prompt
    $app.on('input', '#ni-stage-pt-content', () => {
        if (!extension_settings[EXT_NAME]) extension_settings[EXT_NAME] = {};
        extension_settings[EXT_NAME].roleplayPrompt = q('#ni-stage-pt-content')?.value || '';
        niSaveSettings();
        niSyncRoleplayToDepth();
    });

    // 重置默认提示词
    $app.on('click', '#ni-stage-pt-reset', () => {
        const el = q('#ni-stage-pt-content');
        if (el) {
            el.value = ROLEPLAY_PROMPT;
            if (!extension_settings[EXT_NAME]) extension_settings[EXT_NAME] = {};
            extension_settings[EXT_NAME].roleplayPrompt = ROLEPLAY_PROMPT;
            niSaveSettings();
            niSyncRoleplayToDepth();
        }
    });

    // 清洗 API 输入框
    $app.on('input', '#ni-clean-key, #ni-clean-url, #ni-clean-model', () => niSaveSettings());
    $app.on('click', '#ni-clean-fetch-models', () =>
        fetchModels('ni-clean-url', 'ni-clean-key', 'ni-clean-model-select', 'ni-clean-model'));
    $app.on('click', '#ni-vec-fetch-models', () =>
        fetchModels('ni-vec-url', 'ni-vec-key', 'ni-vec-model-select', 'ni-vec-model'));

    // 向量化按钮
    $app.on('click', '#ni-vec-cfg-btn', () => niTogglePanel('ni-vec-api', 'ni-vec-cfg-btn'));
    $app.on('click', '#ni-vec-stage-btn', () => niToggleStagePanel());  // 选择阶段 → 展开/收起面板
    $app.on('click', '#ni-btn-vec', () => niStartVec());             // 开始向量化 → 直接用当前勾选
    $app.on('click', '#ni-btn-vec-fill', () => niVecFillMissing());    // 补全缺失向量块

    // 向量化阶段面板内按钮
    $app.on('click', '#ni-vsp-all',     () => { qa('#ni-vec-stage-selector .ni-vec-stage-chk').forEach(c => c.checked = true); });
    $app.on('click', '#ni-vsp-none',    () => { qa('#ni-vec-stage-selector .ni-vec-stage-chk').forEach(c => c.checked = false); });
    $app.on('click', '#ni-vsp-pending', () => {
        qa('#ni-vec-stage-selector .ni-vec-stage-chk').forEach(c => {
            const idx = parseInt(c.value);
            c.checked = !S.stageVecDone[idx];
        });
    });

    $app.on('click', '#ni-vsp-debug', async () => {
        try {
            const chunks = await dbLoadByNovel();
            const stageCount = {};
            const rawFingerprintCount = {};
            chunks.forEach(c => {
                const si = Number(c.stageIdx);
                stageCount[si] = (stageCount[si] || 0) + 1;
                const fingerprint = String(c.fingerprint || '(旧版未记录)');
                rawFingerprintCount[fingerprint] = (rawFingerprintCount[fingerprint] || 0) + 1;
            });
            const fingerprintCount = {};
            for (const [rawFingerprint, count] of Object.entries(rawFingerprintCount)) {
                const fingerprint = rawFingerprint === '(旧版未记录)'
                    ? rawFingerprint
                    : (await niSafeVectorFingerprint(rawFingerprint) || '(摘要不可用)');
                fingerprintCount[fingerprint] = (fingerprintCount[fingerprint] || 0) + count;
            }
            const currentFingerprint = await niSafeVectorFingerprint(getVectorFingerprint());
            const dimensionReport = summarizeVectorCompatibility(chunks);

            let msg = '=== IndexedDB 诊断 ===\n';
            msg += `novelKey: ${S.novelKey || '(空)'}\n`;
            msg += `总向量块数: ${chunks.length}\n`;
            msg += `stageMapN: ${S.stageMapN}\n`;
            msg += `stageVecDone: ${JSON.stringify(S.stageVecDone)}\n\n`;
            if (dimensionReport.dimensions.length) {
                msg += `数据库向量维度: ${dimensionReport.dimensions.map(dimension => `${dimension}维×${dimensionReport.dimensionCounts[dimension]}`).join('，')}\n`;
            }
            if (niQueryVectorCompatibility?.queryDimensions > 0) {
                msg += `最近查询向量维度: ${niQueryVectorCompatibility.queryDimensions}\n`;
            }
            msg += `本机向量配置指纹: ${currentFingerprint || '(摘要不可用)'}\n`;
            if (Object.keys(fingerprintCount).length) {
                msg += '数据库向量来源指纹:\n';
                Object.entries(fingerprintCount).forEach(([fingerprint, n]) => {
                    msg += `  ${fingerprint}: ${n} 块\n`;
                });
            }
            msg += '说明：指纹仅供诊断；跨设备导入或本机切换模型后，已有向量仍会打标并参与召回。\n\n';

            if (chunks.length > 0) {
                msg += '各阶段实际向量块数:\n';
                let hasAnomaly = false;
                Object.entries(stageCount).sort((a,b)=>a[0]-b[0]).forEach(([si, n]) => {
                    msg += `  第${si}阶段: ${n} 块\n`;
                });
                // 检测异常：标记已向量但实际0块
                for (let si = 1; si <= S.stageMapN; si++) {
                    if (S.stageVecDone[si] && !stageCount[si]) {
                        msg += `\n⚠️ 第${si}阶段标记为已向量，但 IndexedDB 中无向量块！\n`;
                        msg += `   可能原因：API 调用失败（Key/地址/模型有误）或限速被截断。\n`;
                        msg += `   建议：检查 API 配置后重新向量化该阶段。\n`;
                        hasAnomaly = true;
                    }
                }
            } else {
                msg += '⚠️ IndexedDB 中没有任何向量数据！\n';
                if (Object.values(S.stageVecDone).some(v => v)) {
                    msg += '   但 stageVecDone 显示已向量——可能是 API 失败被忽略。\n';
                    msg += '   请检查 API 配置后重新向量化。\n';
                }
            }
            const modal = q('#ni-vec-debug-modal');
            const content = q('#ni-vec-debug-content');
            if (modal && content) {
                content.textContent = msg;
                content.scrollTop = 0;
                modal.style.display = 'flex';
            } else {
                alert(msg);
            }
        } catch(e) {
            alert('诊断失败: ' + e.message);
        }
    });

    $app.on('click', '#ni-vec-debug-close', () => {
        const modal = q('#ni-vec-debug-modal');
        if (modal) modal.style.display = 'none';
    });
    $app.on('click', '#ni-vec-debug-modal', function(e) {
        if (e.target === this) this.style.display = 'none';
    });

    $app.on('input', '#ni-vec-key, #ni-vec-url, #ni-vec-model', () => niSaveSettings());
    $app.on('change', '#ni-vec-url, #ni-vec-model', () => {
        niSaveSettings();
        niRefreshCurrentVectorSourceHint().catch(e => console.warn('[NI] 刷新向量来源提示失败:', e));
    });

    // 注入设置折叠
    $app.on('click', '#ni-inj-toggle', () => {
        const body = document.getElementById('ni-inj-body');
        if (!body) return;
        const isOpen = body.style.display !== 'none';
        body.style.display = isOpen ? 'none' : '';
        const chevron = document.querySelector('#ni-inj-toggle .ni-inj-chevron');
        if (chevron) chevron.style.transform = isOpen ? '' : 'rotate(180deg)';
    });
    $app.on('input change', '#ni-inj-depth, #ni-recall-topk, #ni-recall-thresh, #ni-vec-msg-tag, #ni-vec-msg-count, #ni-vec-inj-pos, #ni-vec-inj-role, #ni-char-inj-pos, #ni-char-inj-depth, #ni-char-inj-role, #ni-plot-inj-pos, #ni-plot-inj-depth, #ni-plot-inj-role, #ni-plot-inj-max-tokens, #ni-dev-inj-pos, #ni-dev-inj-depth, #ni-dev-inj-role, #ni-dev-inj-max-tokens, #ni-global-head-inj-pos, #ni-global-head-inj-depth, #ni-global-head-inj-role, #ni-global-tail-inj-pos, #ni-global-tail-inj-depth, #ni-global-tail-inj-role', () => niSaveSettings());
    $app.on('input change', '#ni-plot-inj-max-tokens', () => niUpdateStageInjectionBudgetNote());

    // 玩法模式：切换后立刻刷新说明 / 预览，并同步到「注入一览 · 即将注入」
    $app.on('change', '#ni-play-mode', function() {
        const cfg = extension_settings[EXT_NAME] || (extension_settings[EXT_NAME] = {});
        cfg.playMode = niNormalizePlayMode(this.value);
        niRenderPlayModeUI();
        niSaveSettings();
        niInjRenderSoon();
    });
    $app.on('input', '#ni-play-mode-custom', function() {
        const cfg = extension_settings[EXT_NAME] || (extension_settings[EXT_NAME] = {});
        cfg.playModeCustomPrompt = this.value;
        niRenderPlayModeUI();
        niSaveSettings();
        niInjRenderSoon();
    });

    // 原著还原引擎：总开关与子开关
    $app.on('change', '#ni-fidelity-chk, #ni-fid-foreshadow-chk, #ni-fid-voice-chk, #ni-fid-relgraph-chk, #ni-fid-pivot-prose-chk', () => {
        niSaveSettings();
        niSyncFidelityUI();
    });
    // 原著还原引擎：手写文本框落盘并刷新预览
    $app.on('change blur', '#ni-prequel-title, #ni-prequel-text, #ni-relgraph-custom', () => {
        niSaveSettings();
        niRefreshFidelityUI();
    });
    // 原著还原引擎：折叠/展开（展开时刷新预览）
    $app.on('click', '#ni-fidelity-toggle-head', () => {
        const body = q('#ni-fidelity-body');
        const icon = q('#ni-fidelity-chevron');
        if (!body) return;
        const isOpen = body.style.display !== 'none';
        body.style.display = isOpen ? 'none' : '';
        if (icon) icon.style.transform = isOpen ? '' : 'rotate(180deg)';
        if (!isOpen) niRefreshFidelityUI();
    });
    // 前作遗产包：蒸馏导出（当前小说 → JSON 账本）
    $app.on('click', '#ni-prequel-btn-distill', () => {
        const title = q('#ni-prequel-title')?.value?.trim() || S.novelKey || '前作';
        let pack;
        try { pack = niDistillPrequelPackFromState(S, title); } catch (e) {
            toastr?.error?.(`蒸馏失败：${e?.message || e}`);
            return;
        }
        const jsonText = JSON.stringify(pack, null, 2);
        const ta = q('#ni-prequel-text');
        if (ta) ta.value = jsonText;
        const cfg = extension_settings[EXT_NAME];
        cfg.prequelTitle = pack.title || title;
        cfg.prequelText = jsonText;
        niSaveSettings();
        niRefreshFidelityUI();
        try {
            const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `${(pack.title || 'prequel').replace(/[\\/:*?"<>|]/g, '_')}.ni-prequel.json`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        } catch (_) { /* 下载失败不影响账本写入 */ }
        toastr?.success?.('已将当前小说蒸馏为前作遗产包并导出 JSON');
    });
    // 前作遗产包：AI 起草（书名 + 大纲/百科简介 → 结构化账本）
    $app.on('click', '#ni-prequel-btn-ai', async function() {
        const btn = this;
        const title = q('#ni-prequel-title')?.value?.trim() || '';
        const outline = q('#ni-prequel-text')?.value?.trim() || '';
        if (!title && !outline) {
            toastr?.info?.('请先输入前作书名，或在下方粘贴大纲/百科简介');
            return;
        }
        btn.disabled = true;
        try {
            const promptText = niBuildPrequelDraftPrompt(title || '前作', outline);
            const raw = await callCleanApi([
                { role: 'system', content: '你是原著前史提炼助手，请严格输出要求的前作遗产 JSON。' },
                { role: 'user', content: niApplyUserSubstitution(promptText) },
            ]);
            const normalized = niNormalizePrequelPack(raw);
            const outText = normalized ? JSON.stringify(normalized, null, 2) : String(raw || '').trim();
            const ta = q('#ni-prequel-text');
            if (ta) ta.value = outText;
            const cfg = extension_settings[EXT_NAME];
            cfg.prequelTitle = normalized?.title || title;
            cfg.prequelText = outText;
            niSaveSettings();
            niRefreshFidelityUI();
            toastr?.success?.('已生成前作遗产账本，可直接核对微调');
        } catch (e) {
            console.warn('[NI] 生成前作遗产失败:', e);
            toastr?.error?.(`生成前作遗产失败：${e?.message || e}`);
        } finally {
            btn.disabled = false;
        }
    });
    // 前作遗产包：导入 / 清空
    $app.on('click', '#ni-prequel-btn-import', () => q('#ni-prequel-file')?.click());
    $app.on('change', '#ni-prequel-file', async function() {
        const f = this.files?.[0];
        this.value = '';
        if (!f) return;
        try {
            const raw = await f.text();
            const pack = niNormalizePrequelPack(raw);
            const titleEl = q('#ni-prequel-title');
            if (titleEl && pack?.title) titleEl.value = pack.title;
            const ta = q('#ni-prequel-text');
            if (ta) ta.value = pack ? JSON.stringify(pack, null, 2) : raw;
            niSaveSettings();
            niRefreshFidelityUI();
            toastr?.success?.(`已导入前作遗产「${pack?.title || f.name}」`);
        } catch (e) {
            toastr?.error?.(`导入失败：${e?.message || e}`);
        }
    });
    $app.on('click', '#ni-prequel-btn-clear', () => {
        const titleEl = q('#ni-prequel-title');
        const ta = q('#ni-prequel-text');
        if (titleEl) titleEl.value = '';
        if (ta) ta.value = '';
        niSaveSettings();
        niRefreshFidelityUI();
        toastr?.info?.('已清空前作遗产');
    });

    // 世界设定注入设置 change
    $app.on('input change', '#ni-world-inj-pos, #ni-world-inj-depth, #ni-world-inj-role', () => niSaveSettings());

    // 世界设定模块：展开/收起
    $app.on('click', '#ni-world-toggle-head', () => {
        const body = q('#ni-world-body-wrap');
        const icon = q('#ni-world-chevron');
        if (!body) return;
        const isOpen = body.style.display !== 'none';
        body.style.display = isOpen ? 'none' : '';
        if (icon) icon.style.transform = isOpen ? '' : 'rotate(180deg)';
    });

    // 世界设定：AI全部生成
    $app.on('click', '#ni-world-gen-all', () => niWorldGenAll());
    niBindLoreSourceControls();
    // 世界书条目读取放在空闲时再做，不阻塞首次打开
    niDeferIdle(() => niRefreshLoreSourcePickers({ reset: true }));

    // 世界设定：分类生成提示词
    $app.on('click', '#ni-world-prompt-btn', () => niTogglePanel('ni-world-pb', 'ni-world-prompt-btn'));
    $app.on('input change', '.ni-world-prompt-textarea', function() {
        niWorldSavePrompt(this.value);
    });

    // 世界设定：添加大类
    $app.on('click', '.ni-world-add-cat', () => niWorldAddCat());
    $app.on('click', '.ni-world-remove-btn', () => niWorldDeleteCat());

    // 用户代入角色
    $app.on('click', '#ni-user-sub-cfg-btn', () => {
        niTogglePanel('ni-user-sub-panel', 'ni-user-sub-cfg-btn');
        niRenderUserSubUI();
    });
    $app.on('click', '#ni-user-sub-prompt-btn', () => {
        niTogglePanel('ni-user-sub-pb', 'ni-user-sub-prompt-btn');
        niSyncUserSubPromptPreview();
    });
    $app.on('input change', '#ni-user-sub-prompt-preview', () => {
        niSaveUserSubPromptFromUI();
    });
    $app.on('change', '#ni-user-sub-chk', async function() {
        await niSaveUserSubFromUI({ rerender: true });
        await niPersistUserSubConfig({ immediate: true });
    });
    $app.on('click', '.ni-user-sub-mode-btn', async function() {
        const cfg = niGetUserSubConfig();
        cfg.userSubMode = niNormalizeUserSubMode(this.dataset.userSubMode);
        niRefreshUserSubDependents({ rerenderUserSub: true });
        await niPersistUserSubConfig({ immediate: true });
    });
    // 代入角色可搜索选择器：点开/过滤/选择
    $app.on('click', '#ni-user-sub-char-toggle', function(e) {
        e.stopPropagation();
        niToggleUserSubCharPicker();
    });
    $app.on('click', '#ni-user-sub-char-panel', e => e.stopPropagation());
    $app.on('click', '#ni-user-sub-char-picker .ni-char-picker-option', async function() {
        const cfg = niGetUserSubConfig();
        const idx = this.dataset.charIdx || '';
        niSelectUserSubChar(idx);
        cfg.userSubCharIdx = idx;
        cfg.userSubAliases = niUserSubDefaultAliasesForChar(idx);
        await niSaveUserSubChatStates({});
        niRefreshUserSubDependents({ rerenderUserSub: true });
        await niPersistUserSubConfig({ immediate: true });
    });
    $app.on('input', '#ni-user-sub-char-search', function() {
        niRenderUserSubCharPicker(this.value);
    });
    $app.on('keydown', '#ni-user-sub-char-search', function(e) {
        if (e.key === 'Escape') {
            e.preventDefault();
            niCloseUserSubCharPicker();
        } else if (e.key === 'Enter') {
            const first = q('#ni-user-sub-char-list .ni-char-picker-option');
            if (first) {
                e.preventDefault();
                first.click();
            }
        }
    });
    // 点击面板外任意处关闭
    $app.on('click', function(e) {
        if (!e.target.closest?.('#ni-user-sub-char-picker')) niCloseUserSubCharPicker();
    });
    $app.on('click', '#ni-user-sub-add', async function() {
        const cfg = niGetUserSubConfig();
        const c = S.characters[parseInt(cfg.userSubCharIdx, 10)] || null;
        cfg.userSubAliases = niReadUserSubAliasesFromUI();
        cfg.userSubAliases.push({
            text: '',
            firstStage: c ? (getCharFirstStage(c) || '') : '',
            kind: 'custom',
        });
        niRefreshUserSubDependents({ rerenderUserSub: true });
        await niPersistUserSubConfig({ immediate: true });
        const last = q('#ni-user-sub-list .ni-user-sub-row:last-child .ni-user-sub-name');
        last?.focus();
    });
    $app.on('click', '#ni-user-sub-reset', async function() {
        await niSaveUserSubChatStates({});
        niRefreshUserSubDependents({ rerenderUserSub: true });
    });
    $app.on('change', '.ni-user-sub-enabled', async function() {
        const row = this.closest('.ni-user-sub-row');
        await niSaveUserSubRowState(row);
        niRefreshUserSubDependents();
    });
    $app.on('input', '.ni-user-sub-name', () => {
        niSaveUserSubFromUI();
    });
    $app.on('change', '.ni-user-sub-name', async function() {
        const row = this.closest('.ni-user-sub-row');
        await niMigrateUserSubRowState(row);
        niSaveUserSubFromUI();
        await niSaveUserSubRowState(row);
        niRefreshUserSubDependents();
    });
    $app.on('click', '.ni-user-sub-del', async function() {
        const row = this.closest('.ni-user-sub-row');
        await niDeleteUserSubRowState(row);
        row?.remove();
        await niSaveUserSubFromUI({ rerender: true });
        await niPersistUserSubConfig({ immediate: true });
    });

    // 底栏导航
    $app.on('click', '.ni-nav-btn', function() {
        const page = $(this).data('page');
        if (page) {
            niSwitchPage(page, this);
            if (page === 'plot') renderPlots({ force: true });
            if (page === 'char') renderCharacters({ force: true });
            // 切换到阶段页时强制刷新，确保向量化状态标签实时更新
            if (page === 'stage') niBuildStagesWithChunksIfNeeded();
            // 注入一览：每次打开都按当前设置重新预览
            if (page === 'inject') niInjRender();
        }
    });

    // 注入一览页：分栏切换 / 复制 / 展开收起 / 刷新 / 清空
    $app.on('click', '#ni-pg-inject .ni-iv-tab', function() {
        _niInjTab = this.dataset.injTab || 'upcoming';
        niInjRender();
    });
    $app.on('click', '#ni-iv-expand', function() {
        _niInjAllOpen = !_niInjAllOpen;
        niInjRender();
    });
    $app.on('click', '#ni-iv-refresh', function() {
        niInjRender();
    });
    $app.on('click', '#ni-iv-clear', function() {
        if (!NI_INJ_REC.items.length && !NI_INJ_REC.recall && !NI_INJ_REC.input.length) return;
        if (!confirm('清空本页面的注入记录？（只影响这里的显示，不影响任何设置和注入）')) return;
        niInjClearRecords();
    });
    $app.on('click', '#ni-pg-inject .ni-iv-copy', function() {
        const list = niInjGetTabList();
        const it = list[Number(this.dataset.copy)];
        const text = it ? (it.content ?? it.text ?? '') : '';
        if (text) niInjCopyText(text);
    });
    // v1.1.23：「不再召回」/「恢复召回」
    $app.on('click', '#ni-pg-inject .ni-iv-exclude', function() {
        const it = niInjRecallCardList()[Number(this.dataset.exclude)];
        if (!it) return;
        niInjToast(niVecRecallExcludeSelected(it) ? '已加入「不再召回」，下一轮起生效' : '这一段已经在「不再召回」列表中');
    });
    $app.on('click', '#ni-pg-inject .ni-iv-restore', function() {
        if (niVecRecallRestoreExcluded(Number(this.dataset.restore))) niInjToast('已恢复召回，下一轮起生效');
    });
    $app.on('click', '#ni-audit-open', function(e) {
        e.preventDefault();
        niAuditOpen();
    });
    $app.on('click', '#ni-audit-close', () => {
        const modal = q('#ni-audit-modal');
        if (modal) modal.style.display = 'none';
    });
    $app.on('click', '#ni-audit-modal', function(e) {
        if (e.target === this) this.style.display = 'none';
    });
    $app.on('click', '[data-audit-mute]', function() {
        const uid = this.dataset.auditMute;
        if (!uid) return;
        const muted = niAuditGetMuted();
        if (!muted.includes(uid)) muted.push(uid);
        niSaveSettings();
        niAuditRender();
    });

    // 剧情 tab
    $app.on('click', '#ni-pg-plot .ni-tab', function() {
        const tab = $(this).data('tab');
        if (tab) niSwitchTab(tab, this);
    });

    // 偏差分析
    $app.on('click', '#ni-btn-dev', async () => {
        const result = await niRunDev();
        if (result?.ok) niResetDevAutoCounter();
    });
    $app.on('click', '#ni-dev-cfg-btn', () => {
        niToggleDevCfgPanel();
    });
    $app.on('click', '#ni-dev-prompt-btn', () => {
        niTogglePanel('ni-dev-pb', 'ni-dev-prompt-btn');
    });
    $app.on('click', '#ni-dev-facts-history-btn', function() {
        const panel = q('#ni-dev-facts-history');
        if (!panel) return;
        const open = panel.hidden;
        panel.hidden = !open;
        this.setAttribute('aria-expanded', String(open));
    });
    $app.on('click', '#ni-dev-facts-history-clear', async function(e) {
        e.preventDefault();
        e.stopPropagation();
        if (!Array.isArray(S.devFactHistory) || !S.devFactHistory.length) return;
        if (!confirm('确定清除所有变更记录吗？当前分支事实不会受影响。')) return;
        S.devFactHistory = [];
        await niQueueDeviationGuideSave({ immediate: true });
        niSyncDeviationResultUI({ preserveBody: true });
    });
    $app.on('click', '#ni-dev-facts-edit-toggle', async function() {
        const editing = this.getAttribute('aria-expanded') === 'true';
        if (!editing) {
            this.setAttribute('aria-expanded', 'true');
            this.textContent = '保存';
            niSyncDeviationResultUI({ preserveBody: true });
            const firstInput = q('#ni-dev-facts-list')?.querySelector('.ni-dev-fact-inline-input');
            niResizeDeviationFactInlineInput(firstInput);
            firstInput?.focus();
            return;
        }
        const sections = niUpdateDeviationSectionsFromUI();
        this.setAttribute('aria-expanded', 'false');
        this.textContent = '编辑';
        if (!niBuildDeviationGuideFromSections(sections).trim()) {
            S.devCoveredFloor = 0;
            S.devLastRange = null;
        }
        await niQueueDeviationGuideSave({ immediate: true });
        niSyncDeviationResultUI({ preserveBody: true });
    });
    $app.on('click', '#ni-dev-preserved-edit-toggle', async function() {
        const editing = this.getAttribute('aria-expanded') === 'true';
        if (editing) {
            niUpdateDeviationSectionsFromUI();
            await niQueueDeviationGuideSave({ immediate: true });
            niSyncDeviationResultUI({ preserveBody: true, forceInputs: true });
        }
        this.setAttribute('aria-expanded', editing ? 'false' : 'true');
        this.textContent = editing ? '编辑' : '完成';
        niTogglePreservedEditor(!editing);
    });
    $app.on('click', '.ni-dev-kind-toggle[data-target]', function(e) {
        // 「当前偏差约束」的折叠头：切换 textarea 显示
        if (e.target.closest('textarea')) return;
        const ta = q(`#${this.dataset.target}`);
        if (!ta) return;
        ta.hidden = !ta.hidden;
        this.classList.toggle('ni-dev-kind-collapsed', ta.hidden);
    });
    $app.on('input', '.ni-dev-fact-inline-input', function() {
        niResizeDeviationFactInlineInput(this);
    });
    $app.on('click', '.ni-dev-fact-remove', function(e) {
        e.preventDefault();
        const row = this.closest('.ni-dev-fact-row-editing');
        if (!row) return;
        const nextInput = row.nextElementSibling?.querySelector?.('.ni-dev-fact-inline-input')
            || row.previousElementSibling?.querySelector?.('.ni-dev-fact-inline-input');
        row.remove();
        (nextInput || q('#ni-dev-fact-add'))?.focus();
    });
    $app.on('click', '#ni-dev-fact-add', function(e) {
        e.preventDefault();
        niAppendDeviationFactInlineDraft();
    });
    $app.on('change', '#ni-dev-auto-enabled', async () => {
        niSyncDevAutoUI({ syncNote: true });
        niSaveSettings();
        if (!q('#ni-dev-auto-enabled')?.checked) {
            S.devAutoLastFloor = null;
            return;
        }
        await niStartDevAutoCatchup({ announce: true }).catch(e => {
            console.warn('[NI] 自动偏差分析启动失败:', e);
            const noteEl = q('#ni-dev-note');
            if (noteEl) noteEl.textContent = `自动更新启动失败: ${e.message || e}`;
            return { ok: false, error: e };
        });
    });
    $app.on('input change', '#ni-dev-auto-every, #ni-dev-manual-msg-count', () => {
        niSyncDevAutoUI();
        niSaveSettings();
        niResetDevAutoCounter();
    });
    $app.on('change', '#ni-dev-ai-only', () => {
        niSyncDevAiOnlySwitch();
        niSaveSettings();
        niSyncDevAutoUI({ syncNote: true });
        niResetDevAutoCounter();
    });
    $app.on('input', '#ni-dev-pt-content', () => niSaveSettings());
    $app.on('click', '#ni-dev-pt-reset', () => {
        const el = q('#ni-dev-pt-content');
        if (el) el.value = DEV_PROMPT;
        niSaveSettings();
    });
    $app.on('input', '#ni-dev-current-constraint, #ni-dev-preserved-facts', function() {
        const sections = niUpdateDeviationSectionsFromUI();
        if (!niBuildDeviationGuideFromSections(sections).trim()) {
            S.devCoveredFloor = 0;
            S.devLastRange = null;
        }
        niSyncDeviationResultUI({ preserveBody: true });
        niQueueDeviationGuideSave();
    });
    $app.on('blur', '#ni-dev-current-constraint, #ni-dev-preserved-facts', async function() {
        const sections = niUpdateDeviationSectionsFromUI();
        if (!niBuildDeviationGuideFromSections(sections).trim()) {
            S.devCoveredFloor = 0;
            S.devLastRange = null;
        }
        await niQueueDeviationGuideSave({ immediate: true });
        niSyncDeviationResultUI({ preserveBody: true });
    });
    $app.on('click', '#ni-dev-retry-btn', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await niRunDev({ retry: true });
    });
    $app.on('click', '#ni-dev-result-toggle', (e) => {
        if (e.target?.closest?.('#ni-dev-retry-btn')) return;
        const body = q('#ni-dev-result-body');
        const btn  = q('#ni-dev-result-toggle > i:last-child');
        if (!body) return;
        const isOpen = body.style.display !== 'none';
        body.style.display = isOpen ? 'none' : 'block';
        if (btn) btn.className = isOpen ? 'ti ti-chevron-down' : 'ti ti-chevron-up';
    });

    // 剧情tab切换时记录当前tab，并根据是否时间轴隐藏删除/编辑按钮
    $app.on('click', '.ni-plot-tab-row .ni-tab[data-tab]', function() {
        niSetCurrentPlotTab($(this).data('tab') || 'timeline');
        niSyncPlotActionButtons(true);
    });

    $app.on('click', '#ni-plot-link-btn', () => niRepairBranchLinks());
    $app.on('click', '#ni-plot-add-btn', () => {
        const currentPlotTab = niGetCurrentPlotTab();
        const type = ['main','sub','pivot'].includes(currentPlotTab) ? currentPlotTab : 'main';
        niOpenPlotModal('add', type, null);
    });
    // 剧情事件 编辑模式
    $app.on('click', '#ni-plot-edit-btn', () => niTogglePlotEdit());
    // 剧情事件 删除模式
    $app.on('click', '#ni-plot-del-btn', () => niTogglePlotDel());
    // 删除确认/取消
    $app.on('click', '#ni-plot-del-cancel', () => niTogglePlotDel());
    $app.on('click', '#ni-plot-del-confirm', () => {
        niConfirmPlotDel();
    });
    // modal 保存/取消
    $app.on('click', '#ni-plot-modal-save', () => {
        niSavePlotModal();
    });
    $app.on('click', '#ni-plot-modal-cancel', () => niClosePlotModal());
    // modal 点背景关闭
    $app.on('click', '#ni-plot-modal', function(e) {
        if (!e.target.closest?.('#ni-plot-main-picker')) niClosePivotMainPicker();
        if (e.target === this) niClosePlotModal();
    });
    $app.on('click', '#ni-plot-main-picker-toggle', function(e) {
        e.stopPropagation();
        niTogglePivotMainPicker();
    });
    $app.on('click', '#ni-plot-main-picker-panel', e => e.stopPropagation());
    $app.on('input', '#ni-plot-main-picker-search', function() {
        niFilterPivotMainPicker(this.value);
    });
    $app.on('keydown', '#ni-plot-main-picker-search', function(e) {
        if (e.key === 'Escape') {
            e.preventDefault();
            niClosePivotMainPicker();
        } else if (e.key === 'Enter') {
            const first = q('#ni-plot-main-picker-list .ni-main-picker-option');
            if (first) {
                e.preventDefault();
                niSelectPivotMain(first.dataset.mainKey || '');
            }
        }
    });
    $app.on('click', '.ni-main-picker-option', function() {
        niSelectPivotMain(this.dataset.mainKey || '');
    });
    // modal 类型按钮
    $app.on('click', '.ni-plot-type-btn', function() {
        qa('.ni-plot-type-btn').forEach(b => b.classList.remove('on'));
        this.classList.add('on');
        const type = $(this).data('ptype');
        niRefreshPlotParentField(type, q('#ni-plot-modal-title-input')?.value.trim() || '');
        niRefreshPivotAfterMainField(type);
        niRefreshPlotInsertField(type);
    });
    // 删除模式：点击事件卡选中
    $app.on('click', '.ni-plot-del-mode .ni-plot-item, .ni-plot-del-mode .ni-tl-item', function(e) {
        e.stopPropagation();
        const el = this;
        // 从id反推 type 和 idx
        const id = el.id; // ni-pi-ni-tp-main-0 或 ni-tl-main-0
        let type = null, idx = null;
        const m1 = id.match(/ni-pi-ni-tp-(main|sub|pivot)-(\d+)/);
        const m2 = id.match(/ni-tl-(main|sub|pivot)-(\d+)/);
        const m = m1 || m2;
        if (m) { type = m[1]; idx = parseInt(m[2]); }
        if (!type) return;
        const key = `${type}:${idx}`;
        el.classList.toggle('ni-plot-selected', niTogglePlotDeleteSelection(key));
    });
    // 编辑模式：点击事件卡弹出编辑框
    $app.on('click', '.ni-plot-edit-mode .ni-plot-item, .ni-plot-edit-mode .ni-tl-item', function(e) {
        e.stopPropagation();
        const id = this.id;
        const m1 = id.match(/ni-pi-ni-tp-(main|sub|pivot)-(\d+)/);
        const m2 = id.match(/ni-tl-(main|sub|pivot)-(\d+)/);
        const m = m1 || m2;
        if (!m) return;
        niTogglePlotEdit(); // 退出编辑模式
        niOpenPlotModal('edit', m[1], parseInt(m[2]));
    });

    // 阶段划分面板按钮
    $app.on('click', '#ni-stage-map-btn', () => niOpenStagePanel());
    $app.on('click', '#ni-sp-ai-btn',     () => niAutoStageByPivot());
    $app.on('click', '.ni-sp-add-btn',    () => niAddStageSlot());
    $app.on('click', '.ni-sp-cancel-btn', () => niCloseStagePanel());
    $app.on('click', '#ni-sp-confirm-btn',() => {
        niConfirmStageMap();
        void niSaveStageRuntimeSettings({ saveMapping: true });
    });

    // 阶段/角色 AI 生成按钮
    $app.on('click', '#ni-btn-gen-chars',  () => niGenCharsManual());
    $app.on('click', '.ni-char-ai-one-btn', function(e) {
        e.preventDefault();
        e.stopPropagation();
        niGenOneCharManual(Number(this.dataset.charIdx));
    });
    $app.on('click', '#ni-btn-gen-stages',       () => niGenStagesManual(false));
    $app.on('click', '#ni-btn-gen-stages-empty', () => niGenStagesManual(true));

    // 角色 Tab 切换
    $app.on('click', '#ni-char-tab-row .ni-tab', function() {
        niSwitchCharTab($(this).data('role'));
    });
    $app.on('change', '#ni-char-page-size', function() {
        niSetCharPageSize(this.value);
    });
    $app.on('change', '#ni-char-page-current', function() {
        niSetCharPage(this.value);
    });
    $app.on('keydown', '#ni-char-page-size, #ni-char-page-current', function(e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (this.id === 'ni-char-page-size') niSetCharPageSize(this.value);
        else niSetCharPage(this.value);
    });
    $app.on('click', '#ni-char-page-prev', () => niChangeCharPage(-1));
    $app.on('click', '#ni-char-page-next', () => niChangeCharPage(1));
    // + 添加角色：打开弹窗
    $app.on('click', '#ni-btn-add-char', () => {
        const modal = q('#ni-add-char-modal');
        if (modal) {
            q('#ni-new-char-name').value = '';
            ['identity','appearance','personality','relations'].forEach(k => {
                const el = q(`#ni-new-char-${k}`);
                if (el) el.value = '';
            });
            const genderEl = q('#ni-new-char-gender');
            if (genderEl) genderEl.value = '';
            // 填充登场阶段选项
            const fsEl = q('#ni-new-char-firststage');
            if (fsEl) {
                fsEl.innerHTML = '<option value="">— 不指定 —</option>' +
                    Array.from({length: S.stageMapN}, (_, k) => k + 1)
                        .map(s => `<option value="${s}">第 ${s} 阶段</option>`).join('');
            }
            modal.style.display = 'flex';
        }
    });
    // 弹窗取消
    $app.on('click', '#ni-add-char-cancel', () => {
        const modal = q('#ni-add-char-modal');
        if (modal) modal.style.display = 'none';
    });
    // 弹窗点背景关闭
    $app.on('click', '#ni-add-char-modal', function(e) {
        if (e.target === this) this.style.display = 'none';
    });
    // 弹窗确认添加
    $app.on('click', '#ni-add-char-confirm', () => {
        const name        = q('#ni-new-char-name')?.value?.trim();
        const role        = q('#ni-new-char-role')?.value || '其他';
        const gender      = q('#ni-new-char-gender')?.value?.trim()      || '';
        const identity    = q('#ni-new-char-identity')?.value?.trim()    || '';
        const appearance  = q('#ni-new-char-appearance')?.value?.trim()  || '';
        const personality = q('#ni-new-char-personality')?.value?.trim() || '';
        const relations   = q('#ni-new-char-relations')?.value?.trim()   || '';
        if (!name) { alert('请输入角色姓名'); return; }
        // 登场阶段 → 反查 stageMap 得到 _firstChunkIdx
        const fsVal = q('#ni-new-char-firststage')?.value;
        const fsStage = fsVal ? parseInt(fsVal) : null;
        let firstChunkIdx = null;
        if (fsStage != null && S.stageMapN > 0) {
            const entry = Object.entries(S.stageMap).find(([, si]) => si === fsStage);
            if (entry) firstChunkIdx = Number(entry[0]);
        }
        S.characters.push({ name, role, gender, identity, appearance, personality, relations, enabled: true, _firstChunkIdx: firstChunkIdx });
        niSaveSettings();
        niSwitchCharTab(role);
        const modal = q('#ni-add-char-modal');
        if (modal) modal.style.display = 'none';
    });
    // - 删除模式切换
    $app.on('click', '#ni-btn-del-char', () => niToggleCharDel());
    // 删除模式：点击角色卡选中/取消
    $app.on('click', '.ni-char-card.ni-del-mode', function(e) {
        // 不拦截内部按钮/checkbox等的点击
        if ($(e.target).closest('button, a, input, label').length) return;
        const idx = parseInt($(this).attr('id').replace('ni-cc-', ''));
        if (isNaN(idx)) return;
        $(this).toggleClass('ni-plot-selected', niToggleCharDeleteSelection(idx));
    });
    // 删除模式：取消
    $app.on('click', '#ni-char-del-cancel-btn', () => niToggleCharDel());
    // 删除模式：确认删除
    $app.on('click', '#ni-char-del-confirm-btn', () => niConfirmCharDel());

    // 动态生成元素的事件委托
    $app.on('click', '.ni-plot-head', function(e) {
        if (niIsPlotInteractionModeActive()) {
            e.preventDefault();
            return;
        }
        niTogglePlot($(this).data('plot-id'));
    });
    // Timeline node toggle
    $app.on('click', '.ni-tl-head', function(e) {
        if (niIsPlotInteractionModeActive()) {
            e.preventDefault();
            return;
        }
        const id = $(this).data('tl-id');
        q(`#${id}`)?.classList.toggle('open');
    });
    // Timeline branch link: jump to sub tab and expand that sub plot
    $app.on('click', '.ni-tl-branch-link', function() {
        const subIdx = parseInt($(this).data('sub-idx'));
        if (!Number.isFinite(subIdx) || subIdx < 0) return;
        const targetPage = niSetPlotPageForPosition('sub', subIdx, { render: false });
        const subTabBtn = q('#ni-pg-plot .ni-plot-tab-row .ni-tab[data-tab="sub"]');
        niSwitchTab('sub', subTabBtn);
        setTimeout(() => {
            if (niGetPlotPage('sub') !== targetPage) return;
            const items = qa('#ni-tp-sub .ni-plot-item');
            items.forEach(el => el.classList.remove('open'));
            const target = q(`#ni-tp-sub .ni-plot-item[data-plot-pos="${subIdx}"]`);
            if (target) {
                target.classList.add('open');
                target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }, 60);
    });
    $app.on('click', '.ni-stage-link', function() {
        niJumpToStage(parseInt($(this).data('stage-idx')));
    });
    $app.on('click', '.ni-char-stage-tag', function() {
        niJumpToStage(parseInt($(this).data('stage-idx')));
    });
    $app.on('click', '.ni-char-edit-btn', function() {
        niEditChar(parseInt($(this).data('char-idx')));
    });
    $app.on('click', '.ni-char-save-btn', async function() {
        await niSaveChar(parseInt($(this).data('char-idx')));
    });
    $app.on('click', '#ni-char-auto-sleep-btn', function() {
        const cfg = extension_settings[EXT_NAME] || {};
        cfg.charAutoSleepEnabled = !niCharAutoSleepEnabled();
        cfg._charAutoSleepInitialized = true;
        extension_settings[EXT_NAME] = cfg;
        niSyncCharAutoSleepUI();
        saveSettingsDebounced();
    });
    // 单个角色开关
    $app.on('click', '.ni-char-chk', function() {
        const i = parseInt($(this).data('char-idx'));
        if (!S.characters[i]) return;
        if (niIsUserSubReplaceSelectedChar(i)) {
            globalThis.toastr?.info('该角色已由当前聊天的“用户代入角色”替换，原角色人设保持关闭。');
            renderCharacters();
            return;
        }
        const nowOn = !$(this).hasClass('ni-char-chk-on');
        S.characters[i].enabled = nowOn;
        niClearCharAutoSleep(S.characters[i]);
        $(this).toggleClass('ni-char-chk-on', nowOn);
        q(`#ni-cc-${i}`)?.classList.toggle('ni-char-disabled', !nowOn);
        niSaveSettings();
        renderCharacters();
    });
    // 原始人设眼睛
    $app.on('click', '.ni-char-eye-raw', function() {
        const i = parseInt($(this).data('char-idx'));
        if (!S.characters[i]) return;
        S.characters[i].showRaw = S.characters[i].showRaw === false ? true : false;
        niSaveSettings();
        renderCharacters();
    });
    // AI人设眼睛
    $app.on('click', '.ni-char-eye-ai, .ni-char-eye-ai-r', async function() {
        const i = parseInt($(this).data('char-idx'));
        if (!S.characters[i]) return;
        await niSetCharAiShowEnabled(i, !niGetCharAiShowEnabled(i));
        niSaveSettings();
        renderCharacters();
    });
    // 全开当前 tab 角色
    $app.on('click', '#ni-char-enable-all, #ni-char-enable-all-simple', () => {
        const charTab = niGetCurrentCharTab();
        S.characters.forEach(c => { if ((c.role || '其他') === charTab) { c.enabled = true; niClearCharAutoSleep(c); } });
        niSaveSettings(); renderCharacters();
    });
    // 全关当前 tab 角色
    $app.on('click', '#ni-char-disable-all, #ni-char-disable-all-simple', () => {
        const charTab = niGetCurrentCharTab();
        S.characters.forEach(c => { if ((c.role || '其他') === charTab) { c.enabled = false; niClearCharAutoSleep(c); } });
        niSaveSettings(); renderCharacters();
    });
    // 阶段抽屉：触发按钮开关
    $app.on('click', '#ni-drawer-trigger', function(e) {
        e.stopPropagation();
        const panel = q('#ni-drawer-panel');
        const trigger = q('#ni-drawer-trigger');
        if (!panel) return;
        const isOpen = panel.classList.toggle('open');
        trigger.classList.toggle('open', isOpen);
        if (isOpen) niRenderStageDrawer();
        else q('#ni-drawer-list')?.replaceChildren();
    });
    // 阶段抽屉：点击外部关闭
    $(document).on('click.ni-drawer', function(e) {
        const panel = q('#ni-drawer-panel');
        if (!panel || !panel.classList.contains('open')) return;
        const drawer = q('#ni-stage-drawer');
        if (drawer && !drawer.contains(e.target)) {
            panel.classList.remove('open');
            q('#ni-drawer-trigger')?.classList.remove('open');
            q('#ni-drawer-list')?.replaceChildren();
        }
    });
    // 阶段抽屉：全选
    // 阶段抽屉：显示/隐藏空阶段
    $app.on('click', '#ni-drawer-toggle-empty', function(e) {
        e.preventDefault();
        e.stopPropagation();
        niToggleShowEmptyStages();
        niRenderStageDrawer();
    });
    $app.on('click', '#ni-drawer-all', function(e) {
        e.preventDefault();
        e.stopPropagation();
        niToggleAllStageChars(true);
    });
    // 阶段抽屉：全不选
    $app.on('click', '#ni-drawer-none', function(e) {
        e.preventDefault();
        e.stopPropagation();
        niToggleAllStageChars(false);
    });
    // 阶段抽屉：单个阶段 checkbox
    $app.on('change', '.ni-drawer-item input[type=checkbox]', function(e) {
        e.stopPropagation();
        const idx = parseInt($(this).data('drawer-stage'));
        if (!isNaN(idx)) {
            niToggleCharsByStage(idx, this.checked);
            niUpdateStageDrawerNote();  // 只更新文字，不重建列表
        }
    });
    // 阶段抽屉：点击 item 行触发
    $app.on('click', '.ni-drawer-item', function(e) {
        e.stopPropagation();
        // checkbox 和 label 内部点击均交由原生行为 + change 事件处理，不重复处理
        if (e.target.type === 'checkbox' || e.target.closest('label')) return;
        const cb = this.querySelector('input[type=checkbox]');
        if (!cb) return;
        if (cb.disabled) return;
        cb.checked = !cb.checked;
        // 手动触发 change 事件，统一走 change 分支
        $(cb).trigger('change');
    });
    $app.on('click', '#ni-stage-enable-all', () => {
        niSetAllStagesEnabled(true);
    });
    $app.on('click', '#ni-stage-disable-all', () => {
        niSetAllStagesEnabled(false);
    });
    $app.on('change', '#ni-stage-page-size', function() {
        niSetStagePageSize(this.value);
    });
    $app.on('change', '#ni-stage-page-current', function() {
        niSetStagePage(this.value);
    });
    $app.on('keydown', '#ni-stage-page-size, #ni-stage-page-current', function(e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (this.id === 'ni-stage-page-size') niSetStagePageSize(this.value);
        else niSetStagePage(this.value);
    });
    $app.on('click', '#ni-stage-page-prev', () => niChangeStagePage(-1));
    $app.on('click', '#ni-stage-page-next', () => niChangeStagePage(1));
    $app.on('click', '.ni-stg-chk', function() {
        niToggleStage(parseInt($(this).data('stage-idx')), { source: 'manual' });
    });
    $app.on('click', '.ni-stage-expand-btn', function() {
        niToggleStageBody(parseInt($(this).data('stage-idx')));
    });
    $app.on('click', '.ni-stage-save-btn', function() {
        niSaveStage(parseInt($(this).data('stage-idx')));
    });
    $app.on('click', '.ni-stage-cancel-btn', function() {
        niCancelStageEdit(parseInt($(this).data('stage-idx')));
    });
    $app.on('click', '.ni-node-pill', function() {
        const plotType = $(this).data('plot-type');
        const stageIdx = parseInt($(this).data('stage-idx'));
        const container = q(`#ni-pin-${stageIdx}`);
        // If already expanded for this type → collapse; otherwise expand
        if (container && container.style.display !== 'none' && container.dataset.activeType === plotType) {
            container.style.display = 'none';
            container.dataset.activeType = '';
            $(this).removeClass('ni-pill-active');
        } else {
            // Render inline node list
            const nodes = getNodesForStage(stageIdx);
            const typeMap = { main: '主线节点', sub: '支线节点', pivot: '关键转折' };
            const items = nodes[plotType] || [];
            if (!items.length) { niGoPlot(plotType, stageIdx); return; }
            const html = items.map((p, idx) => `<div class="ni-pin-row ni-pin-type-${plotType}" data-plot-type="${plotType}" data-stage-idx="${stageIdx}" data-item-idx="${idx}" data-node-id="${niEscAttr(niEnsurePlotNodeId(p, plotType, idx))}">
              <i class="ti ti-git-branch ni-pin-icon"></i>
              <span class="ni-pin-title">${niEscHtml(p.title || '')}</span>
              ${p.location ? `<span class="ni-pin-loc"><i class="ti ti-map-pin"></i>${niEscHtml(p.location)}</span>` : ''}
            </div>`).join('');
            container.innerHTML = `<div class="ni-pin-label">${typeMap[plotType] || plotType}</div>${html}`;
            container.dataset.activeType = plotType;
            container.style.display = 'block';
            // Highlight active pill, unhighlight others in same stage
            $(this).closest('.ni-stage-node-pills').find('.ni-node-pill').removeClass('ni-pill-active');
            $(this).addClass('ni-pill-active');
        }
    });
    $app.on('click', '.ni-pin-row', function() {
        const plotType = $(this).data('plot-type');
        const stageIdx = parseInt($(this).data('stage-idx'));
        const itemIdx = parseInt($(this).data('item-idx'));
        const nodeId = $(this).data('node-id');
        niGoPlot(plotType, stageIdx, itemIdx, nodeId);
    });
    $app.on('click', '.ni-sp-node-row', function() {
        niToggleChunkInSlot(parseInt($(this).data('slot-id')), parseInt($(this).data('chunk-idx')));
    });
    $app.on('click', '.ni-slot-toggle', function(e) {
        if ($(e.target).closest('.ni-slot-del-btn').length) return;
        const sid = String($(this).data('slot-id'));
        if (!window._slotOpenStates) window._slotOpenStates = {};
        window._slotOpenStates[sid] = !window._slotOpenStates[sid];
        niRenderStageSlots();
    });
    $app.on('click', '.ni-slot-del-btn', function(e) {
        e.stopPropagation();
        niRemoveStageSlot(parseInt($(this).data('slot-id')));
    });
    $app.on('change', '.ni-slot-name-input', function() {
        niSlotRename(parseInt($(this).data('slot-id')), $(this).val());
    });
    // Fix③: 未分配节点区域折叠切换
    $app.on('click', '#ni-unassigned-head', function() {
        window._unassignedOpen = !window._unassignedOpen;
        niRenderStageSlots();
    });

    // 加载设置
    niLoadSettings();
    niSyncTopbarIconVisibility();
    niEnsureExtensionsMenuTopbarToggle();
    niRenderWorldSettings();
    // 设置 Tab 事件绑定
    // 插件总开关
    $app.on('change', '#ni-plugin-chk', () => niTogglePlugin());
    $app.on('change', '#ni-autosave-chk', function() {
        niAutosave.setEnabled(this.checked);
    });

    // 外观配色
    $app.on('click', '#ni-theme-toggle-head', () => niThemeEditor.togglePanel());
    $app.on('click', '.ni-theme-card', function() {
        niThemeEditor.setPreset(this.dataset.themeCard);
    });
    $app.on('click', '#ni-theme-reset-surface', () => niThemeEditor.resetSurface());
    $app.on('change', '#ni-theme-preset', function() {
        niThemeEditor.setPreset(this.value);
    });
    $app.on('input change', '.ni-theme-color-input', function() {
        niThemeEditor.setColor(this.dataset.themeColor, this.value);
    });
    $app.on('input', '.ni-theme-code', function() {
        niThemeEditor.setColorFromText(this.dataset.themeColorCode, this.value);
    });
    $app.on('blur', '.ni-theme-code', function() {
        niThemeEditor.restoreColorText(this.dataset.themeColorCode);
    });
    $app.on('change', '#ni-theme-borderless', function() {
        niThemeEditor.setBorderless(this.checked);
    });
    $app.on('change', '#ni-theme-cardless', function() {
        niThemeEditor.setCardless(this.checked);
    });
    $app.on('change', '#ni-theme-statusbar-follow', function() {
        niThemeEditor.setStatusbarFollow(this.checked);
    });
    $app.on('change', '#ni-theme-icon-replace', function() {
        niThemeEditor.setIconReplace(this.checked);
    });

    // 全局提示词面板
    $app.on('click', '#ni-global-prompt-btn', () => niToggleGlobalPrompt());
    $app.on('change', '#ni-global-preset-name', function() {
        extension_settings[EXT_NAME].globalPromptPresetName = this.value;
        niSaveSettings();
        niSyncGlobalPromptSourceUI();
    });
    $app.on('focus', '#ni-global-preset-name', () => niSyncGlobalPromptSourceUI());
    $app.on('click', '#ni-global-preset-refresh', () => {
        niSyncGlobalPromptSourceUI();
        niCleanRequestView.invalidatePreview();
    });
    $app.on('change', '#ni-global-source-tavern, #ni-global-source-builtin, #ni-global-source-none', function() {
        if (!this.checked) {
            this.checked = true;
            return;
        }
        if (!extension_settings[EXT_NAME]) extension_settings[EXT_NAME] = {};
        extension_settings[EXT_NAME].globalPromptSource =
            this.id === 'ni-global-source-tavern' ? 'tavern' :
            this.id === 'ni-global-source-none' ? 'none' :
            'builtin';
        niSyncGlobalPromptSourceUI(extension_settings[EXT_NAME]);
        niSaveSettings();
    });
    $app.on('input', '#ni-global-pt-content', () => {
        if (!extension_settings[EXT_NAME]) extension_settings[EXT_NAME] = {};
        extension_settings[EXT_NAME].globalPrompt = q('#ni-global-pt-content')?.value ?? GLOBAL_PROMPT;
        niSaveSettings();
    });
    $app.on('input', '#ni-global-tail-pt-content', () => {
        if (!extension_settings[EXT_NAME]) extension_settings[EXT_NAME] = {};
        extension_settings[EXT_NAME].globalTailPrompt = q('#ni-global-tail-pt-content')?.value ?? GLOBAL_TAIL_PROMPT;
        niSaveSettings();
    });
    $app.on('click', '#ni-global-pt-reset', () => {
        const el = q('#ni-global-pt-content');
        if (el) {
            el.value = GLOBAL_PROMPT;
            if (!extension_settings[EXT_NAME]) extension_settings[EXT_NAME] = {};
            extension_settings[EXT_NAME].globalPrompt = GLOBAL_PROMPT;
            niSaveSettings();
        }
    });
    $app.on('click', '#ni-global-tail-pt-reset', () => {
        const el = q('#ni-global-tail-pt-content');
        if (el) {
            el.value = GLOBAL_TAIL_PROMPT;
            if (!extension_settings[EXT_NAME]) extension_settings[EXT_NAME] = {};
            extension_settings[EXT_NAME].globalTailPrompt = GLOBAL_TAIL_PROMPT;
            niSaveSettings();
        }
    });

    // 小说库 — 保存快照面板
    $app.on('click', '#ni-lib-save-btn', () => {
        const panel = q('#ni-lib-save-panel');
        if (panel) panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
    });
    $app.on('click', '#ni-lib-save-cancel', () => {
        const panel = q('#ni-lib-save-panel');
        if (panel) panel.style.display = 'none';
    });
    $app.on('click', '#ni-lib-save-confirm', () => {
        const name = q('#ni-lib-save-name')?.value?.trim();
        if (!name) { alert('请输入快照名称'); return; }
        niSaveNovelSnapshot(name);
        const panel = q('#ni-lib-save-panel');
        if (panel) panel.style.display = 'none';
        q('#ni-lib-save-name') && (q('#ni-lib-save-name').value = '');
    });
    // 小说库 — 加载/删除
    $app.on('click', '.ni-lib-load-btn', function() {
        niLoadNovelSnapshot(parseInt($(this).data('lib-idx')));
    });
    $app.on('click', '.ni-lib-del-btn', async function() {
        await niDeleteNovelSnapshot(parseInt($(this).data('lib-idx')));
    });
    $app.on('click', '.ni-lib-update-btn', function() {
        niUpdateNovelSnapshot(parseInt($(this).data('lib-idx')));
    });
    $app.on('click', '.ni-lib-rename-btn', function() {
        niRenameNovelSnapshot(parseInt($(this).data('lib-idx')));
    });
    // 对话存档 — 保存 / 载入 / 改名 / 删除
    $app.on('click', '#ni-save-btn', () => {
        const panel = q('#ni-save-panel');
        if (panel) panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
    });
    $app.on('click', '#ni-save-cancel', () => {
        const panel = q('#ni-save-panel');
        if (panel) panel.style.display = 'none';
    });
    $app.on('click', '#ni-save-confirm', async () => {
        const input = q('#ni-save-name');
        await niCreateChatSave(input?.value || '');
        const panel = q('#ni-save-panel');
        if (panel) panel.style.display = 'none';
        if (input) input.value = '';
    });
    $app.on('keydown', '#ni-save-name', function(e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        niCreateChatSave(this.value || '');
        const panel = q('#ni-save-panel');
        if (panel) panel.style.display = 'none';
        if (q('#ni-save-name')) q('#ni-save-name').value = '';
    });
    $app.on('click', '.ni-save-load-btn', function() {
        niApplyChatSave(this.getAttribute('data-save-id'));
    });
    $app.on('click', '.ni-save-rename-btn', function() {
        niRenameChatSave(this.getAttribute('data-save-id'));
    });
    $app.on('click', '.ni-save-del-btn', function() {
        niDeleteChatSave(this.getAttribute('data-save-id'));
    });
    // 使用指导弹窗
    $app.on('click', '#ni-guide-open-btn', () => {
        const m = q('#ni-guide-modal');
        if (m) m.style.display = 'flex';
    });
    $app.on('click', '#ni-guide-close-btn', () => {
        const m = q('#ni-guide-modal');
        if (m) m.style.display = 'none';
    });
    $app.on('click', '#ni-guide-modal', function(e) {
        if (e.target === this) this.style.display = 'none';
    });
    $app.on('change', '#ni-lib-page-size', function() {
        niSetNovelLibraryPageSize(this.value);
    });
    $app.on('change', '#ni-lib-page-current', function() {
        niSetNovelLibraryPage(this.value);
    });
    $app.on('keydown', '#ni-lib-page-size, #ni-lib-page-current', function(e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (this.id === 'ni-lib-page-size') niSetNovelLibraryPageSize(this.value);
        else niSetNovelLibraryPage(this.value);
    });
    $app.on('click', '#ni-lib-page-prev', () => niChangeNovelLibraryPage(-1));
    $app.on('click', '#ni-lib-page-next', () => niChangeNovelLibraryPage(1));

    // 导入/导出
    $app.on('click', '#ni-export-btn', () => niExportData());
    $app.on('click', '#ni-import-btn', () => q('#ni-import-fi')?.click());
    $app.on('change', '#ni-import-fi', function() {
        const f = this.files?.[0];
        if (f) { niImportData(f); this.value = ''; }
    });

    // 清除缓存
    $app.on('click', '#ni-clear-vec-btn', () => niClearVecCache());
    $app.on('click', '#ni-clear-all-btn', () => niClearAllData());

    // ── 文风模块 ──
    // 设置面板开关
    $app.on('click', '#ni-style-cfg-btn', () => {
        niTogglePanel('ni-style-cfg-panel', 'ni-style-cfg-btn');
        // 打开时填充段落下拉
        if (q('#ni-style-cfg-panel')?.classList.contains('on')) niStylePopulateChunkSel();
    });
    // 提示词面板开关
    $app.on('click', '#ni-style-prompt-btn', () => {
        niTogglePanel('ni-style-pb', 'ni-style-prompt-btn');
    });
    // 提示词重置
    $app.on('click', '#ni-style-pt-reset', () => {
        const el = q('#ni-style-pt-content');
        if (el) el.value = STYLE_PROMPT;
        niSaveSettings();
    });
    // 模式切换
    $app.on('change', '#ni-style-mode', () => {
        niStyleSyncMode();
        niSaveSettings();
    });
    // 采样参数变更 → 保存
    $app.on('change', '#ni-style-sample-len, #ni-style-chunk-sel', () => niSaveSettings());
    // 结果手动编辑 → 同步到 S.styleGuide
    $app.on('input', '#ni-style-result', function() {
        S.styleGuide = this.value;
    });
    $app.on('blur', '#ni-style-result', async function() {
        S.styleGuide = this.value;
        niSaveSettings();
        if (S.novelKey) await niServerSaveHeavy(S.novelKey, S.heavyFileKey);
    });
    // 结果区收起/展开
    $app.on('click', '#ni-style-result-toggle', () => {
        const body = q('#ni-style-result-body');
        const btn  = q('#ni-style-result-toggle i:last-child');
        if (!body) return;
        const isOpen = body.style.display !== 'none';
        body.style.display = isOpen ? 'none' : 'block';
        if (btn) btn.className = isOpen ? 'ti ti-chevron-down' : 'ti ti-chevron-up';
    });
    // 生成文风按钮
    $app.on('click', '#ni-btn-style', () => {
        const cfg = extension_settings[EXT_NAME] || {};
        const srcMode = niNormalizeStyleSourceMode(cfg.styleSourceMode);
        if (srcMode === 'direct') { alert('当前文风来源是「直接使用世界书 / 预设条目」，不需要 AI 生成。勾选的条目会直接作为文风要求。'); return; }
        if (srcMode === 'ai') { niGenerateStyle(); return; }
        const sample = niBuildLorebookText(niStylePickerEntries(), cfg.styleLoreIds || [], { header: '范文' });
        niGenerateStyle({ sample });
    });

    // 切换到设置页时刷新小说库和缓存信息
    $app.on('click', '.ni-nav-btn[data-page="settings"]', () => {
        niRenderNovelLibrary({ force: true });

    });

    // 恢复 UI 状态
    if (canUseDerivedModules(S)) {
        // 恢复文件状态显示
        if (S.chunkStatus.length) {
            q('#ni-chunk-info').style.display = 'block';
            q('#ni-st-chunks').textContent = S.chunkStatus.length;
            renderChunkList();
        }
        renderPlots();
        renderCharacters();
        buildStages();
        setBtn('#ni-btn-vec', false);
        if (S.vecDone) {
            setBtn('#ni-btn-vec', false, '<i class="ti ti-check"></i>向量化完成');
        }
        niStylePopulateChunkSel();
        niSyncCleanButtonState();
    }

    // 监听酒馆事件：发消息前注入上下文
    eventSource.on(event_types.CHAT_COMPLETION_PROMPT_READY, onPromptReady);
    eventSource.makeLast?.(event_types.CHAT_COMPLETION_PROMPT_READY, niFinalUserSubPromptRewrite);
    eventSource.makeLast?.(event_types.MESSAGE_RECEIVED, niPostprocessUserSubMessage);
    niBindDeviationAutoUpdateEvents();
    if (event_types.CHAT_CHANGED) {
        eventSource.on(event_types.CHAT_CHANGED, () => {
            _niDetachedUserSubConfig = null;
            niLoadPlotPagesFromChat();
            niLoadStagePageFromChat();
            niRefreshUserSubDependents({ rerenderUserSub: true });
            setTimeout(() => {
                niLoadPlotPagesFromChat({ render: true });
                niLoadStagePageFromChat({ render: true });
                niRefreshUserSubDependents({ rerenderUserSub: true });
            }, 350);
        });
    }
    niResetDevAutoCounter();
    setTimeout(() => {
        niStartDevAutoCatchup().catch(e => console.warn('[NI] 自动偏差分析启动追赶失败:', e));
    }, 800);

    console.log('[NI] 小说注入插件 加载完成');
});

// ============================================================
// 阶段划分面板
// ============================================================

// 面板内临时状态：{ slotId: { label, chunkSet: Set<chunkIdx> } }
// ── niSaveSettings / syncSettingsToUI 补丁 ───────────────────
// 在插件已有的 niSaveSettings / syncSettingsToUI 之后追加穿书字段同步

const _niSaveSettingsOrig = window.niSaveSettings;
window.niSaveSettings = function () {
    if (typeof _niSaveSettingsOrig === 'function') _niSaveSettingsOrig();
    const cfg = extension_settings[EXT_NAME];
    if (cfg.pluginEnabled !== false) {
        cfg.transBookMode = document.getElementById('ni-tb-chk')?.checked ?? cfg.transBookMode;
    }
    cfg.tbAdvancePrompt  = document.getElementById('ni-tb-advance-prompt')?.value || cfg.tbAdvancePrompt;
    cfg.tbInferPrompt    = document.getElementById('ni-tb-infer-prompt')?.value   || cfg.tbInferPrompt;
    cfg.tbOngoingPrompt  = document.getElementById('ni-tb-ongoing-prompt')?.value || cfg.tbOngoingPrompt;
    cfg.tbDisplayStatusbar = document.getElementById('ni-tb-display-statusbar')?.checked ?? cfg.tbDisplayStatusbar;
    cfg.tbDisplayPopup     = document.getElementById('ni-tb-display-popup')?.checked     ?? cfg.tbDisplayPopup;
    cfg.tbSpoilerGate      = document.getElementById('ni-tb-spoiler-gate')?.checked ?? cfg.tbSpoilerGate;
    cfg.tbImmersionMode    = document.getElementById('ni-tb-immersion-mode')?.checked ?? cfg.tbImmersionMode;
    cfg.tbAutoJudge        = document.getElementById('ni-tb-auto-judge')?.checked ?? cfg.tbAutoJudge;
    cfg.tbImmersionPrompt  = document.getElementById('ni-tb-immersion-prompt')?.value || cfg.tbImmersionPrompt || TB_DEFAULT_IMMERSION_PROMPT;
};

// syncSettingsToUI 补丁：切换到设置页时将穿书字段同步到 UI
const _niSyncSettingsToUIOrig = window.syncSettingsToUI || syncSettingsToUI;
const _niSyncSettingsToUIPatched = function () {
    if (typeof _niSyncSettingsToUIOrig === 'function') _niSyncSettingsToUIOrig();
    const cfg = extension_settings[EXT_NAME] || {};
    const chk = document.getElementById('ni-tb-chk');
    if (chk) niSyncTransBookToggleUI();
    const advEl = document.getElementById('ni-tb-advance-prompt');
    if (advEl) advEl.value = cfg.tbAdvancePrompt || TB_DEFAULT_ADVANCE_PROMPT;
    const inferEl = document.getElementById('ni-tb-infer-prompt');
    if (inferEl) inferEl.value = cfg.tbInferPrompt || TB_DEFAULT_INFER_PROMPT;
    const ongoingEl = document.getElementById('ni-tb-ongoing-prompt');
    if (ongoingEl) ongoingEl.value = cfg.tbOngoingPrompt || TB_DEFAULT_ONGOING_PROMPT;
    const statusbarChkSync = document.getElementById('ni-tb-display-statusbar');
    if (statusbarChkSync) statusbarChkSync.checked = !!cfg.tbDisplayStatusbar;
    const popupChkSync = document.getElementById('ni-tb-display-popup');
    if (popupChkSync) popupChkSync.checked = !!cfg.tbDisplayPopup;
    const spoilerGateChkSync = document.getElementById('ni-tb-spoiler-gate');
    if (spoilerGateChkSync) spoilerGateChkSync.checked = cfg.tbSpoilerGate !== false;
    const immersionModeChkSync = document.getElementById('ni-tb-immersion-mode');
    if (immersionModeChkSync) immersionModeChkSync.checked = !!cfg.tbImmersionMode;
    const autoJudgeChkSync = document.getElementById('ni-tb-auto-judge');
    if (autoJudgeChkSync) autoJudgeChkSync.checked = !!cfg.tbAutoJudge;
    const immersionPromptEl = document.getElementById('ni-tb-immersion-prompt');
    if (immersionPromptEl) immersionPromptEl.value = cfg.tbImmersionPrompt || TB_DEFAULT_IMMERSION_PROMPT;
    if (typeof niSyncGlobalPromptSourceUI === 'function') niSyncGlobalPromptSourceUI(cfg);
};
window.syncSettingsToUI = _niSyncSettingsToUIPatched;

// ── onPromptReady 补丁：注入穿书开场/推进/持续/沉浸提示词 ─────
// 直接在 CHAT_COMPLETION_PROMPT_READY 上追加一个独立监听
// 注意：此处不再重复 import，而是直接追加到 eventData.chat，
// 与 onPromptReady 内 doInject 的 fallback 逻辑一致，避免双重 import 开销。
// 「选取条目注入」走 setExtensionPrompt 兜底槽位时，需要下一轮把该槽位清空，
// 保证只注入一次（eventData.chat 路径本身就是一次性的）。
let _niPickPromptFallbackPending = false;
jQuery(document).ready(function () {
    if (typeof eventSource !== 'undefined' && typeof event_types !== 'undefined') {
        eventSource.on(event_types.CHAT_COMPLETION_PROMPT_READY, async (eventData) => {
            if (eventData?.dryRun) return;
            if (extension_settings[EXT_NAME]?.pluginEnabled === false) return;
            if (!extension_settings[EXT_NAME]?.transBookMode) return;

            const cfg = extension_settings[EXT_NAME];
            let setExtensionPromptFn = null;
            try {
                const mod = await import('/script.js');
                setExtensionPromptFn = mod.setExtensionPrompt || null;
            } catch (_) {}

            const _inject = (slotKey, content) => {
                content = niApplyUserSubstitution(content);
                if (!content.trim()) {
                    setExtensionPromptFn?.(slotKey, '', 1, 1, true, 0);
                    return false;
                }
                niInjRecAdd(slotKey, content, 1, 1, 0);
                if (eventData?.chat && Array.isArray(eventData.chat)) {
                    niInsertIntoEventChat(eventData.chat, content, 1, 1, 0);
                    return false;
                } else if (setExtensionPromptFn) {
                    setExtensionPromptFn(slotKey, content, 1, 1, true, 0);
                    return true;
                }
                return false;
            };

            // ── 选取条目注入：用户在留台单里手动挑选的剧情条目，只对本轮生效 ──
            // 即使穿书提示词处于暂停状态，也按用户明确的手动选择注入本轮。
            const pickInjection = niTbConsumePendingPickInjection();
            if (pickInjection) {
                _niPickPromptFallbackPending = _inject(`${EXT_NAME}_tb_pick`, pickInjection);
            } else if (_niPickPromptFallbackPending) {
                _inject(`${EXT_NAME}_tb_pick`, '');
                _niPickPromptFallbackPending = false;
            }

            const immersionAppend = niTbGetImmersionAppend(cfg);
            const pausedPromptSlots = niResolvePausedTransbookPromptSlots({
                paused: !!S.tbPaused,
                immersionContent: immersionAppend,
            });
            if (pausedPromptSlots) {
                // 暂停开场/推进/持续提示词；沉浸提示只由自己的开关控制。
                _inject(`${EXT_NAME}_tb_advance`, pausedPromptSlots.advanceContent);
                _inject(`${EXT_NAME}_tb_ongoing`, pausedPromptSlots.ongoingContent);
                return;
            }

            // ── 一次性推进/开场提示词 ──────────────────────────
            // 只有当前确实停在首节点时才注入开场提示词。
            // 用户从状态栏/弹窗切到后续节点后，早期未归档节点不能再抢占当前阶段。
            if (!niTbPeekPendingAdvancePrompt()) {
                const nodes = niGetTbNodes();
                if (nodes.length > 0) {
                    niTbReconcileCurrentNode(nodes);
                    if (S.tbCurIdx === 0 && !nodes[0].done) {
                        niTbWriteOpeningPrompt();
                    }
                }
            }

            const pendingAdvancePrompt = niTbConsumePendingAdvancePrompt();
            if (pendingAdvancePrompt) {
                const content = pendingAdvancePrompt + immersionAppend;
                _inject(`${EXT_NAME}_tb_advance`, content);
                // 一次性提示词发出后，本次不再叠加持续提示词，避免重复
                return;
            }

            // ── 持续提示词：每条消息都注入 ───────────────────────
            // 节点必须走归档进度推导（niTbGetInjectionNode）：锚点 tbCurIdx 不随
            // 勾选归档移动，直接按锚点下标取节点会在锚点归档后继续注入已归档内容。
            const nodes = niGetTbNodes();
            const curNode = niTbGetInjectionNode(nodes) || nodes[0];
            if (!curNode) return;

            const ongoingTpl = (cfg.tbOngoingPrompt || TB_DEFAULT_ONGOING_PROMPT).trim();
            const ongoingContent = ongoingTpl
                .replace(/{B_TITLE}/g, curNode.title)
                .replace(/{B_BODY}/g,  curNode.body || '（暂无描述）') + immersionAppend;
            _inject(`${EXT_NAME}_tb_ongoing`, ongoingContent);
        });
        eventSource.makeLast?.(event_types.CHAT_COMPLETION_PROMPT_READY, niFinalUserSubPromptRewrite);
    }
});

// ── ST 事件监听：消息渲染后挂载状态栏 ────────────────────────

jQuery(document).ready(function () {
    if (typeof eventSource === 'undefined' || typeof event_types === 'undefined') return;

    // 消息渲染完成后挂载状态栏
    const onRendered = (messageId) => {
        if (!extension_settings[EXT_NAME]?.transBookMode) return;
        setTimeout(() => niTbRenderStoryBar({ resetView: true }), 100);
    };

    eventSource.on(event_types.MESSAGE_RENDERED,            onRendered);
    eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED,  onRendered);

    // 自动判定节点：开启后每轮 AI 回复渲染完成，自动检测当前节点是否完成
    //（内部有楼层防重与开关/暂停检查，判定未完成时静默跳过）
    eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED, (messageId) => {
        if (!extension_settings[EXT_NAME]?.transBookMode) return;
        if (typeof window.niPopAutoJudgeFromAiMessage === 'function') {
            window.niPopAutoJudgeFromAiMessage(Number(messageId));
        }
    });

    // 真正生成新消息时解钉预览节点：之后的重挂载才允许自动回正到当前节点
    eventSource.on(event_types.MESSAGE_RECEIVED, () => niTbUnpinView());
    eventSource.on(event_types.MESSAGE_SENT,     () => niTbUnpinView());

    // 楼层删除 / 重新生成 / 改写后核对 AI 判定归档的依据：依据楼层没了就恢复为未完成
    //（MESSAGE_DELETED 的参数是删除后的总条数，这里用不到，直接按当前对话全量核对）
    let _niTbEvidenceTimer = 0;
    const niTbCheckArchiveEvidence = () => {
        clearTimeout(_niTbEvidenceTimer);
        _niTbEvidenceTimer = setTimeout(async () => {
            if (!extension_settings[EXT_NAME]?.transBookMode) return;
            if (typeof window.niTbValidateArchiveEvidence !== 'function') return;
            try {
                const titles = await window.niTbValidateArchiveEvidence();
                if (titles?.length && typeof window.niPopNotifyArchiveInvalidated === 'function') {
                    window.niPopNotifyArchiveInvalidated(titles);
                }
            } catch (e) {
                console.warn('[NI] 核对归档依据失败:', e);
            }
        }, 800);
    };
    [event_types.MESSAGE_DELETED, event_types.MESSAGE_SWIPED, event_types.MESSAGE_EDITED]
        .filter(Boolean)
        .forEach(ev => eventSource.on(ev, niTbCheckArchiveEvidence));

    // 切换对话：重置状态，重新加载
    eventSource.on(event_types.CHAT_CHANGED, () => {
        document.getElementById('ni-storybar')?.remove();
        niTbResetPromptRuntimeState();
        if (typeof window.niPopResetAutoJudgeFloor === 'function') window.niPopResetAutoJudgeFloor();
        niTbLoadState();
        niTbSyncPauseUI();
        niRefreshUserSubDependents({ rerenderUserSub: true });
        // 短暂延迟等对话 DOM 就绪
        setTimeout(() => niTbRenderStoryBar(), 300);
    });

    // 剧情页打开时初始化穿书模式 UI；保留设置页触发兼容旧布局
    const $app = typeof $ !== 'undefined' ? $(document.getElementById('ni-app') || document) : null;
    if ($app) {
        $app.on('click', '.ni-nav-btn[data-page="plot"], .ni-nav-btn[data-page="settings"]', () => {
            setTimeout(() => { niTbInitSettingsUI(); niRenderPlayModeUI(); }, 50);
        });
    }
    setTimeout(() => niTbInitSettingsUI(), 100);

    // niConfirmStageMap 后刷新状态栏
    const _origConfirm = window.niConfirmStageMap;
    if (typeof _origConfirm === 'function') {
        window.niConfirmStageMap = function () {
            _origConfirm.apply(this, arguments);
            setTimeout(() => niTbRenderStoryBar(), 200);
        };
    }

    // 初次加载：如果已有对话且穿书模式开启，挂载状态栏
    niTbLoadState();
    setTimeout(() => niTbRenderStoryBar(), 500);

});

console.log('[NI-TB] 穿书模式模块已加载');

// ══════════════════════════════════════════════════════════════
// 穿书弹窗控制逻辑
// ══════════════════════════════════════════════════════════════
(function niPopupInit() {
    'use strict';

    // ── 工具函数 ──
    // 注意：bootstrap 后 FAB/popup 已移到父页面 document，所以优先在父页面查找
    function q(id) {
        // _niPopDoc 在 bootstrap 后才赋值，这里做兼容处理
        const parentDoc = (typeof _niPopDoc !== 'undefined') ? _niPopDoc : document;
        return parentDoc.getElementById(id) || document.getElementById(id);
    }
    function niPopEsc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

    // ── 状态 ──
    let _popOpen = false;
    let _popInferring = false;
    let _popInferExp = true;
    let _popStageOpen = false;
    let _popPage = 'stage';   // 'stage'=阶段目录 | 'node'=主线/支线/转折
    let _popCurIdx = 0;   // 当前节点索引
    let _popStagePage = 1;
    let _popNodePage = 1;
    let _popPickMode = false;   // 选取条目注入：在节点列表里挑剧情（可多选）
    let _popPickNotice = '';    // 选取成功后的提示文案
    let _popPickSet = new Set(); // 选取条目注入：本轮勾选的节点全局下标（可多选）
    let _popJudgeBusy = false;  // AI 节点判定请求进行中
    let _popJudge = null;       // 最近一次 AI 判定结果（只作建议，确认后才归档）
    const NI_POP_NODE_PAGE_SIZE = NI_STAGE_PAGE_SIZE_DEFAULT;

    function niPopGetStagePageSize() {
        const cfg = extension_settings[EXT_NAME] || {};
        return niNormalizeStagePageSize(cfg.transBookStagePageSize, DEFAULT_SETTINGS.transBookStagePageSize || NI_TRANSBOOK_STAGE_PAGE_SIZE);
    }

    function niPopGetNodePageSize() {
        const cfg = extension_settings[EXT_NAME] || {};
        return niNormalizeStagePageSize(cfg.transBookNodePageSize, DEFAULT_SETTINGS.transBookNodePageSize || NI_POP_NODE_PAGE_SIZE);
    }

    function niPopSetStagePageSize(value) {
        const cfg = extension_settings[EXT_NAME] || (extension_settings[EXT_NAME] = {});
        cfg.transBookStagePageSize = niNormalizeStagePageSize(value, cfg.transBookStagePageSize || DEFAULT_SETTINGS.transBookStagePageSize || NI_TRANSBOOK_STAGE_PAGE_SIZE);
        _popStagePage = 1;
        saveSettingsDebounced();
        const latest = niPopGetState();
        const view = niPopGetStageView(latest.nodes, latest.viewIdx);
        niPopBuildStages(latest.stages, view.stageIdx);
        return cfg.transBookStagePageSize;
    }

    function niPopSetNodePageSize(value) {
        const cfg = extension_settings[EXT_NAME] || (extension_settings[EXT_NAME] = {});
        cfg.transBookNodePageSize = niNormalizeStagePageSize(value, cfg.transBookNodePageSize || DEFAULT_SETTINGS.transBookNodePageSize || NI_POP_NODE_PAGE_SIZE);
        _popNodePage = 1;
        saveSettingsDebounced();
        const latest = niPopGetState();
        const view = niPopGetStageView(latest.nodes, latest.viewIdx);
        niPopBuildNodes(view.nodes, latest.viewIdx, { alignActive: false });
        return cfg.transBookNodePageSize;
    }

    // ── 从主插件数据拉取节点/阶段信息 ──
    function niPopGetState() {
        // 优先通过主模块暴露的函数读取
        if (typeof window.niCreateTbSnapshot === 'function') {
            const snapshot = window.niCreateTbSnapshot();
            const nodes  = snapshot?.nodes || [];
            const stages = snapshot?.stages || [];
            const S      = window._niS;
            const curIdx = (S && typeof S.tbCurIdx === 'number') ? S.tbCurIdx : _popCurIdx;
            const viewIdx = (S && typeof S.tbViewIdx === 'number') ? S.tbViewIdx : curIdx;
            return { nodes, stages, curIdx, viewIdx };
        }
        if (typeof window.niGetTbNodes === 'function' && typeof window.niGetTbStages === 'function') {
            const nodes  = window.niGetTbNodes();
            const stages = window.niGetTbStages(nodes);
            const S      = window._niS;
            const curIdx = (S && typeof S.tbCurIdx === 'number') ? S.tbCurIdx : _popCurIdx;
            const viewIdx = (S && typeof S.tbViewIdx === 'number') ? S.tbViewIdx : curIdx;
            return { nodes, stages, curIdx, viewIdx };
        }
        // fallback：旧路径
        const cfg = (typeof extension_settings !== 'undefined' && typeof EXT_NAME !== 'undefined')
            ? extension_settings[EXT_NAME] : null;
        const nodes  = (cfg && Array.isArray(cfg.tbNodes))  ? cfg.tbNodes  : [];
        const stages = (cfg && Array.isArray(cfg.tbStages)) ? cfg.tbStages : [];
        const curIdx = (cfg && typeof cfg.tbCurIdx === 'number') ? cfg.tbCurIdx : _popCurIdx;
        return { nodes, stages, curIdx, viewIdx: curIdx };
    }

    function niPopGetStageView(nodes, curIdx) {
        if (typeof window.niTbStageView === 'function') return window.niTbStageView(nodes, curIdx);
        const curNode = nodes[curIdx] || nodes[0];
        if (!curNode) return { nodes: [], curIdx: 0, stageIdx: null };
        const stageNodes = nodes
            .map((nd, idx) => ({ ...nd, _globalIdx: idx }))
            .filter(nd => nd.stageIdx === curNode.stageIdx);
        const localIdx = Math.max(0, stageNodes.findIndex(nd => nd.id === curNode.id));
        return { nodes: stageNodes, curIdx: localIdx, stageIdx: curNode.stageIdx };
    }

    function niPopCommitCurrentIdx(nextIdx, nodes, { archivePrior = false } = {}) {
        if (typeof window.niTbSetCurrentIdx !== 'function') {
            console.error('[NI] 穿书弹窗无法同步当前节点：主状态控制器未就绪');
            return false;
        }
        window.niTbSetCurrentIdx(nextIdx, nodes, { persist: true, archivePrior });
        window.niTbSetViewIdx?.(nextIdx, nodes, { render: true });
        const mainIdx = window._niS?.tbCurIdx;
        _popCurIdx = Number.isFinite(Number(mainIdx)) ? Number(mainIdx) : nextIdx;
        return _popCurIdx === nextIdx;
    }

    // ── 渲染阶段下拉 ──
    function niPopSyncStageValue(stages, curStageIdx) {
        const val = q('ni-pop-stage-val');
        if (!val) return;
        const current = (stages || []).find(stage => stage.enabled !== false && Number(stage.stageIdx) === Number(curStageIdx));
        val.textContent = current?.title || current?.name || (current ? `阶段 ${current.stageIdx}` : '—');
        const fabLabel = q('ni-fab-stage');
        if (fabLabel) {
            const num = Number(curStageIdx);
            fabLabel.textContent = Number.isFinite(num) ? `第 ${num} 阶段` : '阶段';
            fabLabel.title = val.textContent;
        }
    }

    function niPopBuildStages(stages, curStageIdx, { alignActive = false } = {}) {
        const drop = q('ni-pop-stage-drop');
        if (!drop) return;
        const active = (stages || []).filter(s => s.enabled !== false);
        const pagination = niResolveTransbookStagePagination(active, {
            page: _popStagePage,
            pageSize: niPopGetStagePageSize(),
            activeStageIdx: curStageIdx,
            alignActive,
        });
        _popStagePage = pagination.page;
        const pagerHtml = niBuildListPaginationHtml({
            pagination,
            idPrefix: 'ni-pop-stage-page',
            wrapperClass: 'ni-pop-stage-page',
            sizeInputClass: 'ni-pop-stage-page-size',
            pageInputClass: 'ni-pop-stage-page-current',
            pageButtonClass: 'ni-pop-stage-page-btn',
            sizeAriaLabel: '每页小票阶段数',
            pageAriaLabel: '当前小票阶段页码',
        });
        // 阶段徽章：该阶段内条目与偏差档案的挂钩状态（✓ 已触发 / ⚠ 受阻），和右页条目标签同源
        const devByStage = niPopCollectStageDev();
        drop.innerHTML = pagerHtml + pagination.items.map(stage => {
            const idx = Number(stage.stageIdx);
            const badge = devByStage[idx];
            const total = badge ? (badge.done + badge.triggered + badge.blocked + badge.pending) : 0;
            return `<div class="ni-stage-opt${idx === Number(curStageIdx) ? ' active' : ''}" data-stage-idx="${stage.stageIdx}">
              <span class="ni-sdot"></span><span class="ni-stage-opt-title">${niPopEsc(stage.title || stage.name || `阶段 ${stage.stageIdx}`)}</span>${total ? `<span class="ni-stage-opt-cnt">共${total}条</span>` : ''}${niPopStageDevBadge(badge)}
            </div>`;
        }).join('');
        niPopSyncStageValue(active, curStageIdx);
        const foot = q('ni-pop-left-foot');
        if (foot) {
            const doneTotal = Object.values(devByStage).reduce((sum, b) => sum + (b.done || 0), 0);
            foot.innerHTML = `共 <b>${active.length}</b> 个阶段 · <b>${doneTotal}</b> 条已归档`;
        }
    }

    function niPopCollectStageDev() {
        const out = {};
        const { nodes } = niPopGetState();
        (nodes || []).forEach(nd => {
            const key = Number(nd?.stageIdx);
            if (!Number.isFinite(key)) return;
            const st = nd?.done ? 'done' : niPopNodeDevStatus(nd);
            const b = out[key] || (out[key] = { done: 0, triggered: 0, blocked: 0, pending: 0 });
            b[st] = (b[st] || 0) + 1;
        });
        return out;
    }

    function niPopStageDevBadge(b) {
        if (!b || (!b.triggered && !b.blocked)) return '';
        return '<span class="ni-stage-dev">' +
            (b.triggered ? `<span class="d-ok">✓ ${b.triggered}</span>` : '') +
            (b.blocked   ? `<span class="d-warn">⚠ ${b.blocked}</span>`   : '') +
        '</span>';
    }

    // 节点与偏差分析的联动状态：done=已手动归档；triggered=偏差档案里出现了这个节点的情节；blocked=偏差档案里出现了让它难以再发生的事实；pending=尚未触发
    function niPopNodeDevStatus(node) {
        if (node?.done) return 'done';
        let dev = '';
        // 只看"与原著不一样"的部分（当前分支事实 + 当前偏差约束），仍保留的原著事实不算触发
        try {
            const sections = niGetDeviationSections() || {};
            dev = [
                ...(Array.isArray(sections.facts) ? sections.facts.map(f => f?.text || '') : []),
                sections.currentConstraint || '',
            ].filter(Boolean).join('\n');
        } catch (_) { dev = ''; }
        if (!dev.trim()) return 'pending';
        const tokens = String(node?.title || '').split(/[，。、；：！？,;:!?\s·（）()「」《》\-—]+/).filter(t => t.length >= 2);
        const titles = [node?.title, ...(Array.isArray(node?.events) ? node.events.map(e => e?.title || e?.text || e?.name || '') : [])].filter(t => t && String(t).length >= 2).map(String);
        const lines = dev.split(/\n+/).map(l => l.replace(/^[-*•\d.、\s【】]+/, '').replace(/【[^】]*】/g, '')).filter(Boolean);
        if (lines.some(line => titles.some(t => line.includes(t) || t.includes(line)) || tokens.some(tok => line.includes(tok)))) return 'triggered';
        const hardRe = /(死亡|已死|身亡|死了|离队|离开|出走|背叛|失踪|失忆|被废|被贬|被囚|永久|再也无法|不復存在|不复存在)/;
        if (lines.some(line => hardRe.test(line) && tokens.some(tok => line.includes(tok)))) return 'blocked';
        return 'pending';
    }

    function niPopStatusIcon(status) {
        if (status === 'done' || status === 'triggered') return '<i class="ti ti-check"></i>';
        if (status === 'blocked') return '<span class="ni-nr-dot ni-nr-dot-red"></span>';
        return '<span class="ni-nr-dot ni-nr-dot-green"></span>';
    }

    // ── 渲染节点列表 ──
    function niPopBuildNodes(nodes, curIdx, { alignActive = false } = {}) {
        const list = q('ni-pop-node-list');
        if (!list) return;
        list.innerHTML = '';
        const activeLocalIdx = Math.max(0, nodes.findIndex(node => (node._globalIdx ?? -1) === curIdx));
        const nodePageSize = niPopGetNodePageSize();
        if (alignActive) _popNodePage = Math.floor(activeLocalIdx / nodePageSize) + 1;
        const pagination = niResolveStagePagination({
            total: nodes.length,
            page: _popNodePage,
            pageSize: nodePageSize,
        });
        _popNodePage = pagination.page;
        const pageNo = q('ni-pop-page-no');
        if (pageNo) pageNo.textContent = `${pagination.page} / ${pagination.pageCount}`;
        const pagerHtml = niBuildListPaginationHtml({
            pagination,
            idPrefix: 'ni-pop-node-page',
            wrapperClass: 'ni-pop-node-page',
            sizeInputClass: 'ni-pop-node-page-size',
            pageInputClass: 'ni-pop-node-page-current',
            pageButtonClass: 'ni-pop-node-page-btn',
            sizeAriaLabel: '每页小票节点数',
            pageAriaLabel: '当前小票节点页码',
        });
        if (pagerHtml) list.insertAdjacentHTML('beforeend', pagerHtml);
        nodes.slice(pagination.startIndex, pagination.endIndex).forEach((n, pageIdx) => {
            const i = pagination.startIndex + pageIdx;
            const gi = n._globalIdx ?? i;
            const typeMap = { main:'main', sub:'sub', pivot:'pivot', 支线:'sub', 主线:'main', 关键转折:'pivot' };
            const typeKey = typeMap[n.type] || 'main';
            const typeLbl = { main:'主线', sub:'支线', pivot:'关键转折' }[typeKey] || (n.type || '');
            const isDone = !!n.done;
            const isActive = gi === curIdx;
            const devStatus = niPopNodeDevStatus(n);
            const statusTitle = { done: '已归档', triggered: '偏差档案中已出现这段情节', blocked: '偏差档案中出现了让它难以再发生的事实', pending: '尚未触发' }[devStatus];
            // AI 判定归档的节点：把依据楼层挂在状态提示上，方便回查
            const archiveEvidence = isDone ? window._niS?.tbNodeDoneEvidence?.[n.id] : null;
            const evidenceFloors = (archiveEvidence && Array.isArray(archiveEvidence.floors)) ? archiveEvidence.floors.filter(f => Number.isInteger(f)) : [];
            const evidenceTitle = evidenceFloors.length
                ? '（AI 判定依据：' + evidenceFloors.map(f => '第 ' + f + ' 楼').join('、') + '；点此回看；这些楼层被删除或改写后自动恢复为未完成）'
                : '';
            const devLabel = { done: '已归档', triggered: '已触发', blocked: '受阻', pending: '待触发' }[devStatus];

            const g = document.createElement('div');
            g.className = 'ni-node-group' + (isActive ? ' is-active-g' : '');

            const row = document.createElement('div');
            row.id = 'ni-pop-nr' + gi;
            const pickable = _popPickMode && !n.locked;
            const picked = pickable && _popPickSet.has(gi);
            row.className = 'ni-node-row' + (isActive ? ' is-active' : '') + (isDone ? ' is-done' : '') + ' ni-nst-' + devStatus + (pickable ? ' ni-pickable' : '') + (picked ? ' ni-picked' : '');
            row.innerHTML =
                '<span class="ni-nr-num">' + String(i+1).padStart(2,'0') + '</span>' +
                '<span class="ni-nr-tag ni-tag-' + typeKey + '">' + niPopEsc(typeLbl) + '</span>' +
                '<span class="ni-nr-title-blk">' +
                  '<span class="ni-nr-title">' + niPopEsc(n.title) + '</span>' +
                  '<span class="ni-nr-dev ni-nr-dev-' + devStatus + (evidenceFloors.length ? ' ni-nr-dev-evidence' : '') + '" title="' + statusTitle + niPopEsc(evidenceTitle) + '">' + devLabel + (evidenceFloors.length ? ' · 依据 ' + evidenceFloors.map(f => '第' + f + '楼').join(' ') : '') + '</span>' +
                  (n.time || n.location ? '<div class="ni-nr-meta">' +
                    (n.time     ? '<span class="ni-nr-meta-item">🕐 ' + niPopEsc(n.time)     + '</span>' : '') +
                    (n.location ? '<span class="ni-nr-meta-item">📍 ' + niPopEsc(n.location) + '</span>' : '') +
                  '</div>' : '') +
                '</span>' +
                (pickable ? '<span class="ni-nr-pick-go">' + (picked ? '已选 ✓' : '选择') + '</span>' : (_popPickMode && n.locked ? '<span class="ni-nr-pick-go ni-nr-pick-locked">未解锁</span>' : '')) +
                '<span class="ni-nr-status" title="' + statusTitle + niPopEsc(evidenceTitle) + '"><span class="ni-nr-chk' + (isDone ? ' checked' : '') + '" id="ni-pop-chk'+gi+'">' + niPopStatusIcon(devStatus) + '</span></span>';

            row.title = _popPickMode ? (n.locked ? '该条目尚未解锁，无法选取' : (picked ? '点击取消选择这条剧情' : '点击选择这条剧情（可多选）')) : (isActive ? '点击右侧勾选切换归档状态' : '点击切换到此节点');
            row.addEventListener('click', function(e) {
                e.preventDefault();
                // 已归档标签带判定依据时：点标签 = 关闭留台单并跳到依据楼层
                if (e.target.closest('.ni-nr-dev-evidence')) {
                    niPopClose();
                    window.niScrollToFloor(evidenceFloors[0]);
                    return;
                }
                if (_popPickMode) {
                    niPopPickToggleNode(gi);
                    return;
                }
                if (n.locked) return;
                if (!e.target.closest('.ni-nr-chk')) {
                    niPopSetActive(gi, { archivePrior: true });
                    return;
                }
                const chkEl = q('ni-pop-chk' + gi);
                if (typeof window.niTbToggleCheck === 'function') {
                    window.niTbToggleCheck(gi).then(() => {
                        niPopRender();
                    }).catch(e => console.warn('[NI] 弹窗节点归纳切换失败:', e));
                    return;
                }
                // fallback：兼容旧版
                n.done = !n.done;
                chkEl?.classList.toggle('checked', n.done);
                if (chkEl) chkEl.innerHTML = niPopStatusIcon(n.done ? 'done' : niPopNodeDevStatus({ ...n, done: false }));
                row.classList.toggle('is-done', n.done);
                niPopSyncFt(nodes);
                if (typeof saveSettingsDebounced === 'function') saveSettingsDebounced();
            });

            g.appendChild(row);
            // 展开区：概括 + 事件 + 伏笔
            {
                const hasBody  = !!n.body;
                const hasSubs  = Array.isArray(n.sub_notes)   && n.sub_notes.length > 0;
                const foreshadows = (n.branch_links || []).filter(l => l.startsWith('【伏笔】')).map(l => l.replace('【伏笔】', '').trim());
                const hasFore  = foreshadows.length > 0;
                if (hasBody || hasSubs || hasFore || n.desc || n.description) {
                    const dd = document.createElement('div');
                    dd.className = 'ni-node-desc' + (isActive ? ' vis' : '');
                    let html = '';
                    // 概括
                    const bodyTxt = n.body || n.desc || n.description || '';
                    if (bodyTxt) {
                        html += '<div class="ni-nd-body">' + niPopEsc(bodyTxt) + '</div>';
                    }
                    // 事件
                    if (hasSubs) {
                        html += '<div class="ni-nd-section">';
                        n.sub_notes.forEach((s, si) => {
                            html += '<div class="ni-nd-event"><span class="ni-nd-event-num">' + (si+1) + '</span>' + niPopEsc(s) + '</div>';
                        });
                        html += '</div>';
                    }
                    // 伏笔
                    if (hasFore) {
                        html += '<div class="ni-nd-section">';
                        foreshadows.forEach(f => {
                            html += '<span class="ni-nd-foreshadow"><span>🔖</span>' + niPopEsc(f) + '</span>';
                        });
                        html += '</div>';
                    }
                    dd.innerHTML = html;
                    g.appendChild(dd);
                }
            }
            list.appendChild(g);
        });

        // 滚动到当前
        requestAnimationFrame(() => {
            const r = q('ni-pop-nr' + curIdx);
            if (!r) return;
            const g = r.parentElement, l = q('ni-pop-node-list');
            if (l) l.scrollTop += (g.getBoundingClientRect().top - l.getBoundingClientRect().top) - (l.clientHeight/2) + (g.offsetHeight/2);
        });
    }

    function niPopSyncFt(nodes) {
        const done = nodes.filter(n => n.done).length;
        const ftD = q('ni-pop-ft-done'), ftT = q('ni-pop-ft-todo');
        if (ftD) ftD.textContent = done;
        if (ftT) ftT.textContent = nodes.length - done;
    }

    function niPopSyncNav(nodes, curIdx) {
        const localIdx = Math.max(0, nodes.findIndex(n => (n._globalIdx ?? -1) === curIdx));
        q('ni-pop-btn-up')?.classList.toggle('disabled', localIdx === 0);
        q('ni-pop-btn-down')?.classList.toggle('disabled', localIdx >= nodes.length - 1);
        const prog = q('ni-pop-nav-prog');
        if (prog) prog.innerHTML = '<strong>' + (localIdx+1) + '</strong> / ' + nodes.length;
    }

    // ── 更新副标题：阶段•节点标题 #mesID ──
    function niPopSyncSub(nodes, stages, curIdx) {
        const sub = document.getElementById('ni-rcp-sub');
        if (!sub) return;
        const node = nodes[curIdx];
        if (!node) { sub.textContent = '✨ 阶段•节点标题'; return; }
        let stageName = '';
        if (Array.isArray(stages) && stages.length) {
            const s = stages.find(st => st.stageIdx === node.stageIdx)
                   || stages.find(st => Array.isArray(st.nodes) && st.nodes.some(nd => nd?.id === node.id))
                   || stages[0];
            if (s) stageName = s.title || s.name || '';
        }
        let mesID = '';
        try {
            const ctx = (typeof getContext === 'function') ? getContext() : null;
            if (ctx && Array.isArray(ctx.chat) && ctx.chat.length) {
                for (let k = ctx.chat.length - 1; k >= 0; k--) {
                    if (!ctx.chat[k].is_user) {
                        const mid = ctx.chat[k].mes_id ?? ctx.chat[k].id ?? k;
                        mesID = String(mid);
                        break;
                    }
                }
            }
        } catch(e) {}
        const nodeTitle = node.title || '';
        let txt = stageName ? (stageName + '•' + nodeTitle) : nodeTitle;
        if (mesID) txt += ' #' + mesID;
        sub.textContent = '✨ ' + txt;
        const sub2 = document.getElementById('ni-pop-right-sub');
        if (sub2) sub2.textContent = stageName ? `${stageName} · ${nodeTitle}` : nodeTitle;
    }

    // ── 书页版：宽屏左右两页同屏，窄屏上下切页 ──
    function niPopIsWide() {
        try { return window.matchMedia('(min-width: 900px)').matches; } catch (_) { return (window.innerWidth || 0) >= 900; }
    }

    function niPopApplyLayout() {
        const panel = q('ni-popup-panel');
        if (!panel) return;
        const wide = niPopIsWide();
        panel.classList.toggle('ni-book-wide', wide);
        if (wide) {
            // 宽屏：阶段目录常驻左页，不再按"目录页打开"来清空
            _popStageOpen = true;
            q('ni-book-left')?.classList.remove('ni-book-off');
            q('ni-pop-page-stage')?.classList.add('cur');
            q('ni-pop-stage-drop')?.classList.add('vis');
        } else {
            q('ni-pop-page-stage')?.classList.toggle('cur', _popPage === 'stage');
            q('ni-book-left')?.classList.toggle('ni-book-off', _popPage !== 'stage');
            q('ni-pop-stage-drop')?.classList.toggle('vis', _popPage === 'stage');
        }
        niPopSyncBookChrome();
    }

    // ── 书页配色跟随插件主题（纸色由主题背景/文字混出；深色主题自动变暗） ──
    function niPopParseColor(str) {
        const s = String(str || '').trim();
        let m;
        if ((m = s.match(/^#([0-9a-f]{3,4})$/i))) {
            const h = m[1].split('').map(c => parseInt(c + c, 16));
            return { r: h[0], g: h[1], b: h[2], a: h.length > 3 ? h[3] / 255 : 1 };
        }
        if ((m = s.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i))) {
            return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16), a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
        }
        if ((m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i))) {
            return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 };
        }
        return null;
    }
    function niPopMix(c1, c2, t) {
        if (!c1 || !c2) return '';
        const r = Math.round(c1.r + (c2.r - c1.r) * t), g = Math.round(c1.g + (c2.g - c1.g) * t), b = Math.round(c1.b + (c2.b - c1.b) * t);
        return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
    }
    function niPopRgba(c, a) {
        if (!c) return `rgba(63,125,107,${a})`;
        return `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${a})`;
    }
    function niPopSyncBookChrome() {
        const wrap = q('ni-popup-wrap'), fab = q('ni-fab');
        if (!wrap && !fab) return;
        let cs = null;
        try { cs = getComputedStyle(document.getElementById('ni-app') || document.body); } catch (_) { cs = null; }
        const v = (name, fb) => { const val = cs ? String(cs.getPropertyValue(name) || '').trim() : ''; return val || fb; };
        const WHITE = { r: 255, g: 255, b: 255 }, BLACK = { r: 0, g: 0, b: 0 };
        const lumOf = c => { const f = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
        const contrast = (a, b) => { const la = lumOf(a), lb = lumOf(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
        const bgC  = niPopParseColor(v('--ni-surface-bg', '#F4ECD8'));
        const inkC = niPopParseColor(v('--ni-surface-text', '#3A2E24'));
        // 以主题底色本身判断深浅（不能再用"提亮后的纸色"判断，否则深色主题会被当成浅色）：
        // 深色主题 → 纸页只比底色略亮，保持深羊皮纸质感，字色沿用主题的浅色正文；
        // 浅色主题 → 纸页比底色更白，字色沿用主题的深色正文。
        const dark = bgC ? lumOf(bgC) < 0.3 : false;
        const paper = !bgC ? '#FAF4E6' : dark ? niPopMix(bgC, WHITE, 0.10) : niPopMix(bgC, WHITE, 0.55);
        const deep  = !bgC ? '#F0E7D4' : dark ? niPopMix(bgC, WHITE, 0.17) : niPopMix(bgC, BLACK, 0.07);
        const edge  = !bgC ? '#DFD3BB' : dark ? niPopMix(bgC, WHITE, 0.32) : niPopMix(bgC, BLACK, 0.18);
        const paperC = niPopParseColor(paper) || { r: 250, g: 244, b: 230 };
        const ink  = inkC ? niPopMix(inkC, inkC, 0) : '#3A2E24';
        const ink2 = inkC ? niPopMix(inkC, paperC, dark ? 0.16 : 0.22) : '#6B5D4E';
        const ink3 = inkC ? niPopMix(inkC, paperC, dark ? 0.28 : 0.30) : '#8F8273';
        // 深色纸页上，主题色/警示/成功/支线色若与纸面对比不足 4.5:1，则逐档提亮
        const lift = c => { let cur = c; for (let k = 0; k < 6 && contrast(cur, paperC) < 4.5; k++) { const nx = niPopParseColor(niPopMix(cur, WHITE, 0.14)); if (!nx) break; cur = nx; } return cur; };
        const pick = (name, fb) => niPopParseColor(v(name, fb.hex)) || fb.rgb;
        const accent = dark ? lift(pick('--ni-primary', { hex: '#3F7D6B', rgb: { r: 63, g: 125, b: 107 } })) : pick('--ni-primary', { hex: '#3F7D6B', rgb: { r: 63, g: 125, b: 107 } });
        const warn   = dark ? lift(pick('--ni-warning', { hex: '#C75B3A', rgb: { r: 199, g: 91, b: 58 } })) : pick('--ni-warning', { hex: '#C75B3A', rgb: { r: 199, g: 91, b: 58 } });
        const ok     = dark ? lift(pick('--ni-success', { hex: '#6B8E3E', rgb: { r: 107, g: 142, b: 62 } })) : pick('--ni-success', { hex: '#6B8E3E', rgb: { r: 107, g: 142, b: 62 } });
        const pivot  = dark ? lift(pick('--ni-pivot', { hex: '#B4713F', rgb: { r: 180, g: 113, b: 63 } })) : pick('--ni-pivot', { hex: '#B4713F', rgb: { r: 180, g: 113, b: 63 } });
        const accentHex = niPopMix(accent, accent, 0) || '#3F7D6B';
        // 文字用的同色系深/浅变体：浅色纸页用主题的 *-text（更深），深色纸页用提亮后的颜色
        const txt = (c, name) => dark ? c : (niPopParseColor(v(name, '')) || niPopParseColor(niPopMix(c, inkC || BLACK, 0.3)) || c);
        const accentT = txt(accent, '--ni-primary-soft-text'), okT = txt(ok, '--ni-success-text'), warnT = txt(warn, '--ni-warning-text'), pivotT = txt(pivot, '--ni-pivot-text');
        const vars = {
            '--pop-paper': paper, '--pop-paper-deep': deep, '--pop-paper-edge': edge, '--pop-rule': edge,
            '--pop-ink': ink, '--pop-ink-2': ink2, '--pop-ink-3': ink3,
            '--pop-accent': accentHex, '--pop-accent-soft': niPopRgba(accent, 0.12),
            '--pop-warn': niPopMix(warn, warn, 0) || '#C75B3A', '--pop-warn-soft': niPopRgba(warn, 0.14),
            '--pop-ok': niPopMix(ok, ok, 0) || '#6B8E3E', '--pop-ok-soft': niPopRgba(ok, 0.14),
            '--pop-pivot': niPopMix(pivot, pivot, 0) || '#B4713F', '--pop-pivot-soft': niPopRgba(pivot, 0.14),
            '--pop-on-accent': v('--ni-primary-on', '#FFFFFF') || '#FFFFFF',
            '--pop-accent-text': niPopMix(accentT, accentT, 0) || accentHex, '--pop-warn-text': niPopMix(warnT, warnT, 0) || '#C75B3A',
            '--pop-ok-text': niPopMix(okT, okT, 0) || '#6B8E3E', '--pop-pivot-text': niPopMix(pivotT, pivotT, 0) || '#B4713F',
            '--pop-glow': dark ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.5)',
            '--ni-primary': accentHex,
            '--ni-primary-focus': v('--ni-primary-focus', accentHex),
            '--ni-primary-border': v('--ni-primary-border', edge),
            '--font-sans': v('--font-sans', ''),
        };
        [wrap, fab].forEach(el => {
            if (!el) return;
            Object.entries(vars).forEach(([k, val]) => { if (val) el.style.setProperty(k, val); });
        });
    }

    // ── 更新底部时间──
    function niPopSyncTime() {
        const el = document.getElementById('ni-pop-time');
        if (!el) return;
        const pad = n => String(n).padStart(2, '0');
        try {
            const ctx = (typeof getContext === 'function') ? getContext() : null;
            if (ctx && Array.isArray(ctx.chat) && ctx.chat.length) {
                for (let k = ctx.chat.length - 1; k >= 0; k--) {
                    const msg = ctx.chat[k];
                    if (!msg.is_user) {
                        const raw = msg.send_date || msg.date || msg.timestamp;
                        let d = raw ? new Date(raw) : null;
                        if (!d || isNaN(d)) d = new Date();
                        el.textContent = d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate())
                                       + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
                        return;
                    }
                }
            }
        } catch(e) {}
        const now = new Date();
        el.textContent = now.getFullYear() + '-' + pad(now.getMonth()+1) + '-' + pad(now.getDate())
                       + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());
    }

    // ── 更新预览节点；只有列表明确选点时才提交后台节点并归档前序节点 ──
    function niPopSetActive(newIdx, { archivePrior = false } = {}) {
        const { nodes } = niPopGetState();
        if (newIdx < 0 || newIdx >= nodes.length) return;
        if (archivePrior) {
            if (!niPopCommitCurrentIdx(newIdx, nodes, { archivePrior: true })) return;
        } else {
            if (typeof window.niTbSetViewIdx !== 'function') {
                console.error('[NI] 穿书弹窗无法切换预览节点：主状态控制器未就绪');
                return;
            }
            window.niTbSetViewIdx(newIdx, nodes, { render: true, persist: true });
            _popCurIdx = newIdx;
        }
        niPopRender({ alignStagePage: true, alignNodePage: true });
        // 滚动到新节点
        requestAnimationFrame(() => {
            const r = q('ni-pop-nr' + newIdx);
            if (!r) return;
            const g = r.parentElement, l = q('ni-pop-node-list');
            if (l) l.scrollTop += (g.getBoundingClientRect().top - l.getBoundingClientRect().top) - (l.clientHeight/2) + (g.offsetHeight/2);
        });
    }

    // ── 主渲染 ──
    function niPopRender({ alignStagePage = false, alignNodePage = true } = {}) {
        const { nodes, stages, viewIdx } = niPopGetState();
        // 弹窗展示预览节点；后台注入继续使用用户在节点列表中确认的节点。
        _popCurIdx = Number.isInteger(viewIdx) && viewIdx >= 0 && viewIdx < nodes.length ? viewIdx : 0;
        const view = niPopGetStageView(nodes, _popCurIdx);
        niPopApplyLayout();
        niPopSyncStageValue(stages, view.stageIdx);
        const stageDrop = q('ni-pop-stage-drop');
        if (_popStageOpen) {
            niPopBuildStages(stages, view.stageIdx, { alignActive: alignStagePage });
        } else if (stageDrop) {
            stageDrop.innerHTML = '';
        }
        niPopBuildNodes(view.nodes, _popCurIdx, { alignActive: alignNodePage });
        niPopSyncFt(view.nodes);
        niPopSyncNav(view.nodes, _popCurIdx);
        niPopSyncSub(nodes, stages, _popCurIdx);
        // 判定结果在归档 / 取消 / 重新判定 / 换对话之前一直保留：关掉留台单去看正文再回来，
        // 结果卡照样在，不用重新判定
        niPopRestoreJudgeResult(nodes);
    }

    function niPopRestoreJudgeResult(nodes = null) {
        if (!_popJudge || _popJudgeBusy) return;
        const list = Array.isArray(nodes) ? nodes : ((typeof window.niGetTbNodes === 'function') ? window.niGetTbNodes() : []);
        const judged = list.find(n => n.id === _popJudge.nodeId);
        // 节点已不存在或已归档：结果作废
        if (!judged || judged.done) { niPopClearJudgeResult(); return; }
        niPopRenderJudgeResult(_popJudge, { restored: true });
        niPopJudgeSetHint(_popJudge.completed
            ? 'AI 此前判定：已完成；确认后才会归档（可先关掉留台单看正文）'
            : 'AI 此前判定：尚未完成；继续对话后可重新判定', _popJudge.completed ? 'ok' : '');
    }

    // ── 目录 / 节点 两页切换 ──
    function niPopSetPage(page, { render = true } = {}) {
        const next = page === 'node' ? 'node' : 'stage';
        const changed = next !== _popPage;
        _popPage = next;
        // 宽屏两页同屏：目录始终展开；窄屏才按页切换
        _popStageOpen = niPopIsWide() || next === 'stage';
        if (next === 'stage' && _popPickMode) {
            _popPickMode = false;
            _popPickSet.clear();
            niPopSyncPickUI();
        }
        ['stage', 'node'].forEach(name => {
            q('ni-pop-page-' + name)?.classList.toggle('cur', niPopIsWide() || name === next);
        });
        q('ni-pop-tabs')?.querySelectorAll('.ni-pop-tab').forEach(tab => {
            tab.classList.toggle('cur', tab.dataset.page === next);
        });
        if (next === 'node' && !niPopIsWide()) {
            const drop = q('ni-pop-stage-drop');
            if (drop) { drop.classList.remove('vis'); drop.innerHTML = ''; }
        } else if (render) {
            niPopRender({ alignStagePage: changed, alignNodePage: false });
        }
        q('ni-book-left')?.classList.toggle('ni-book-off', !niPopIsWide() && next !== 'stage');
        if (next === 'stage' || niPopIsWide()) q('ni-pop-stage-drop')?.classList.add('vis');
    }

    // ── 选取条目注入：点击按键进入选取态，在节点列表里勾选多条剧情后一起注入下一轮 ──
    function niPopPickCount() {
        return _popPickMode ? _popPickSet.size : 0;
    }

    function niPopSyncPickUI() {
        const bar = q('ni-pick-bar');
        const lbl = q('ni-pop-pick-lbl');
        const hint = q('ni-pop-pick-hint');
        const go = q('ni-pop-btn-pick-go');
        const count = niPopPickCount();
        if (bar) bar.classList.toggle('picking', _popPickMode);
        if (lbl) lbl.textContent = _popPickMode ? '✕ 取消选取' : '✎ 选取条目注入';
        if (go) {
            go.classList.toggle('vis', _popPickMode);
            go.disabled = count === 0;
            go.textContent = count > 0 ? `注入选中条目（${count}）` : '注入选中条目';
        }
        if (hint) {
            hint.textContent = _popPickMode
                ? (count > 0 ? `已选 ${count} 条：可继续点选其它条目，或点右侧「注入选中条目」` : '点击当前阶段列表中的剧情条目进行选择（可多选）')
                : (_popPickNotice || '选择当前阶段的剧情条目注入下一轮（可多选）');
            hint.className = 'ni-pick-hint' + (!_popPickMode && _popPickNotice ? ' ok' : '');
        }
    }

    function niPopTogglePickMode(force) {
        const next = typeof force === 'boolean' ? force : !_popPickMode;
        if (next) {
            const { nodes } = niPopGetState();
            if (!nodes.length) return;
            _popPickNotice = '';
            _popPickMode = true;
            _popPickSet.clear();
            niPopSetPage('node');
            niPopRender({ alignStagePage: false, alignNodePage: true });
        } else {
            _popPickMode = false;
            _popPickSet.clear();
            niPopRender({ alignStagePage: false, alignNodePage: false });
        }
        niPopSyncPickUI();
    }

    // 选取态下点击某条剧情：加选 / 取消选择（不立即注入，点「注入选中条目」才生效）
    function niPopPickToggleNode(gi) {
        const { nodes } = niPopGetState();
        const node = nodes[gi];
        if (!node) return;
        if (node.locked) {
            const hint = q('ni-pop-pick-hint');
            if (hint) { hint.textContent = '该条目尚未解锁，无法选取'; hint.classList.remove('ok'); }
            return;
        }
        if (_popPickSet.has(gi)) _popPickSet.delete(gi); else _popPickSet.add(gi);
        niPopRender({ alignStagePage: false, alignNodePage: false });
        niPopSyncPickUI();
    }

    // 确认「注入选中条目」：按节点顺序拼成一份提示词，注入下一轮
    function niPopConfirmPickSelection() {
        const { nodes } = niPopGetState();
        const idxs = Array.from(_popPickSet).filter(i => nodes[i]).sort((a, b) => a - b);
        if (!idxs.length) { niPopSyncPickUI(); return; }
        const picks = idxs.map(i => nodes[i]);
        // 防剧透硬闸门：所选条目里有排在当前剧情节点之后的，确认一次（可在设置里关闭）
        const _gateOn = extension_settings?.[EXT_NAME]?.tbSpoilerGate !== false;
        if (_gateOn && typeof window.niTbGetInjectionNode === 'function') {
            const _curNode = window.niTbGetInjectionNode(nodes);
            const _curIdx = _curNode
                ? nodes.findIndex(x => x === _curNode || (x?.id && _curNode?.id && x.id === _curNode.id))
                : -1;
            if (_curIdx >= 0) {
                const _after = idxs.filter(i => i > _curIdx).map(i => nodes[i]);
                if (_after.length) {
                    const _names = _after.map(x => `「${x.title || '未命名节点'}」`).join('、');
                    const _msg = `${_names}在当前剧情节点之后，属于还没发生的内容。\n\n现在注入等于提前把后面的剧情交给 AI。确定要选它们吗？`;
                    const _yes = (typeof window.confirm === 'function') ? window.confirm(_msg) : true;
                    if (!_yes) return;
                }
            }
        }
        if (typeof window.niTbSetPendingPickInjection !== 'function') {
            console.error('[NI] 选取条目注入失败：主状态控制器未就绪');
            return;
        }
        const prompt = window.niTbSetPendingPickInjection(picks, nodes);
        if (!prompt) return;
        _popPickMode = false;
        _popPickSet.clear();
        _popPickNotice = picks.length > 1
            ? `已选取 ${picks.length} 条剧情，将注入下一轮`
            : `已选取「${picks[0].title || '未命名节点'}」，将注入下一轮`;
        niPopRender({ alignStagePage: false, alignNodePage: false });
        niPopSyncPickUI();
    }

    // 在留台单正文上左右滑动切换两页
    function niPopBindSwipe() {
        const body = q('ni-popup-panel')?.querySelector('.ni-rcp-body');
        if (!body || body.dataset.swipeBound) return;
        body.dataset.swipeBound = '1';
        let x0 = null, y0 = null;
        body.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; });
        body.addEventListener('pointerup', e => {
            if (x0 == null) return;
            if (niPopIsWide()) { x0 = null; return; }   // 宽屏两页同屏，无需滑动切页
            const dx = e.clientX - x0, dy = e.clientY - y0;
            x0 = null;
            if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            niPopSetPage(dx > 0 ? 'node' : 'stage');
        });
        q('ni-pop-tabs')?.querySelectorAll('.ni-pop-tab').forEach(tab => {
            tab.addEventListener('click', () => niPopSetPage(tab.dataset.page));
        });
    }

    // ── 弹窗开关 ──
    function niPopOpen() {
        _popOpen = true;
        _popPickMode = false;
        _popPickNotice = '';
        _popPickSet.clear();
        // 主渲染会用同一份快照同步当前预览节点；预览不会改写后台注入节点。
        const fab = q('ni-fab'), panel = q('ni-popup-panel'), overlay = q('ni-popup-overlay');
        if (fab) fab.classList.add('open');
        if (panel) { panel.style.display = 'flex'; requestAnimationFrame(() => panel.classList.add('vis')); }
        if (overlay) overlay.style.display = 'block';
        // 强制用 JS 把遮罩层锁定到真实视口，绕开 CSS inset 可能失效的问题
        const wrap = q('ni-popup-wrap');
        if (wrap) {
            wrap.style.position = 'fixed';
            wrap.style.left     = '0';
            wrap.style.top      = '0';
            wrap.style.width    = window.innerWidth  + 'px';
            wrap.style.height   = window.innerHeight + 'px';
            wrap.style.display  = 'flex';
            wrap.style.alignItems    = 'center';
            wrap.style.justifyContent = 'center';
            wrap.style.pointerEvents = 'auto';
        }
        niPopSetPage('stage', { render: false });
        niPopApplyLayout();
        niPopRender({ alignStagePage: true, alignNodePage: false });
        niPopBindSwipe();
        niPopSyncPickUI();
        if (typeof window.niTbSyncPauseUI === 'function') window.niTbSyncPauseUI();
    }
    function niPopClose() {
        _popOpen = false;
        _popStageOpen = false;
        _popPickMode = false;
        _popPickNotice = '';
        _popPickSet.clear();
        niPopSyncPickUI();
        const fab = q('ni-fab'), panel = q('ni-popup-panel'), overlay = q('ni-popup-overlay');
        if (fab) fab.classList.remove('open');
        if (panel) { panel.classList.remove('vis'); setTimeout(() => { panel.style.display = 'none'; }, 380); }
        if (overlay) overlay.style.display = 'none';
        const wrap = q('ni-popup-wrap');
        if (wrap) wrap.style.pointerEvents = 'none';
        const stageDrop = q('ni-pop-stage-drop');
        if (stageDrop) {
            stageDrop.classList.remove('vis');
            stageDrop.innerHTML = '';
        }
    }
    window.niPopOpen  = niPopOpen;
    window.niPopClose = niPopClose;
    // 楼层删除 / 改写导致 AI 判定归档失效时，由主模块调用：刷新留台单并提示
    window.niPopNotifyArchiveInvalidated = function (titles) {
        const list = (Array.isArray(titles) ? titles : []).filter(Boolean);
        if (!list.length) return;
        const msg = '判定依据的楼层已删除或改写，「' + list.join('」「') + '」已恢复为未完成';
        console.log('[NI] ' + msg);
        _popPickNotice = msg;
        if (_popOpen) {
            niPopRender();
            niPopJudgeSetHint(msg, 'err');
        }
    };

    // ── 显示/隐藏浮动按钮──
    function niPopSetVisible(show) {
        const fab = q('ni-fab'), ring = q('ni-fab-ring');
        // 注入的样式表里 #ni-fab 带 display:none !important，普通内联 display 会被它压掉，
        // 悬浮按钮永远显示不出来；这里必须同样以 important 优先级写入。
        if (fab)  fab.style.setProperty('display', show ? 'flex' : 'none', 'important');
        if (ring) ring.style.setProperty('display', 'none', 'important');
    }
    window.niPopSetVisible = niPopSetVisible;

    // ── FAB 拖动 ──
    function niPopInitFab() {
        const fab  = q('ni-fab');
        const ring = q('ni-fab-ring');
        if (!fab) return;

        // 窗口尺寸变化：宽屏 ⇄ 窄屏布局切换
        window.addEventListener('resize', () => {
            if (!_popOpen) return;
            niPopApplyLayout();
            niPopRender({ alignStagePage: false, alignNodePage: false });
        });

        const _win = (typeof _niPopWin !== 'undefined') ? _niPopWin : window;

        let bx = _win.innerWidth - 24 - 100;
        let by = _win.innerHeight - 80 - 36;

        function applyPos() {
            const fw = fab.offsetWidth || 100, fh = fab.offsetHeight || 36;
            bx = Math.max(0, Math.min(_win.innerWidth - fw, bx));
            by = Math.max(0, Math.min(_win.innerHeight - fh, by));
            fab.style.left = bx + 'px';
            fab.style.top  = by + 'px';
            if (ring) {
                ring.style.display = 'none';
            }
        }
        applyPos();

        let dragging = false, moved = false, sx = 0, sy = 0, sbx = 0, sby = 0;

        function startDrag(e) {
            dragging = true; moved = false;
            const p = e.touches ? e.touches[0] : e;
            sx = p.clientX; sy = p.clientY; sbx = bx; sby = by;
            if (e.cancelable) e.preventDefault();
            _win.addEventListener('mousemove', onMove);
            _win.addEventListener('mouseup', onUp);
            _win.addEventListener('touchmove', onMove, { passive: false });
            _win.addEventListener('touchend', onUp);
        }
        function onMove(e) {
            if (!dragging) return;
            if (e.cancelable) e.preventDefault();
            const p = e.touches ? e.touches[0] : e;
            const dx = p.clientX - sx, dy = p.clientY - sy;
            if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
            bx = sbx + dx; by = sby + dy;
            applyPos();
        }
        function onUp(e) {
            dragging = false;
            _win.removeEventListener('mousemove', onMove);
            _win.removeEventListener('mouseup', onUp);
            _win.removeEventListener('touchmove', onMove);
            _win.removeEventListener('touchend', onUp);
            if (!moved) { _popOpen ? niPopClose() : niPopOpen(); }
            else if (e && e.cancelable) e.stopPropagation();
        }
        fab.addEventListener('mousedown', startDrag);
        fab.addEventListener('touchstart', startDrag, { passive: false });
        _win.addEventListener('resize', applyPos);
        _win.addEventListener('resize', function() {
            const wrap = q('ni-popup-wrap');
            if (wrap && _popOpen) {
                wrap.style.width  = _win.innerWidth  + 'px';
                wrap.style.height = _win.innerHeight + 'px';
            }
        });
    }

    // ── 按钮事件 ──
    function niPopBindEvents() {
        q('ni-popup-overlay')?.addEventListener('click', niPopClose);
        q('ni-pop-close')?.addEventListener('click', e => { e.stopPropagation(); niPopClose(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && _popOpen) niPopClose(); });

        q('ni-pop-stage-row')?.addEventListener('click', () => niPopSetPage('stage'));

        q('ni-pop-stage-drop')?.addEventListener('click', e => {
            e.stopPropagation();
            const pageBtn = e.target.closest('.ni-pop-stage-page-btn');
            if (pageBtn && !pageBtn.disabled) {
                const page = parseInt(pageBtn.dataset.page, 10);
                if (Number.isFinite(page)) _popStagePage = page;
                const latest = niPopGetState();
                const view = niPopGetStageView(latest.nodes, latest.viewIdx);
                niPopBuildStages(latest.stages, view.stageIdx);
                q('ni-pop-stage-drop')?.classList.add('vis');
                return;
            }
            const option = e.target.closest('.ni-stage-opt[data-stage-idx]');
            if (!option) return;
            const stageIdx = Number(option.dataset.stageIdx);
            const { nodes } = niPopGetState();
            const firstIdx = nodes.findIndex(node => Number(node.stageIdx) === stageIdx);
            if (firstIdx >= 0 && !niPopCommitCurrentIdx(firstIdx, nodes, { archivePrior: true })) return;
            niPopSetPage('node');
            niPopRender({ alignStagePage: false, alignNodePage: true });
        });
        q('ni-pop-stage-drop')?.addEventListener('change', e => {
            const target = e.target;
            if (target?.classList?.contains('ni-pop-stage-page-size')) {
                niPopSetStagePageSize(target.value);
            } else if (target?.classList?.contains('ni-pop-stage-page-current')) {
                const latest = niPopGetState();
                const view = niPopGetStageView(latest.nodes, latest.viewIdx);
                const active = (latest.stages || []).filter(stage => stage.enabled !== false);
                _popStagePage = niResolveTransbookStagePagination(active, {
                    page: target.value,
                    pageSize: niPopGetStagePageSize(),
                }).page;
                niPopBuildStages(latest.stages, view.stageIdx);
            }
        });
        q('ni-pop-stage-drop')?.addEventListener('keydown', e => {
            if (e.key !== 'Enter') return;
            const target = e.target;
            if (!target?.classList?.contains('ni-pop-stage-page-size') && !target?.classList?.contains('ni-pop-stage-page-current')) return;
            e.preventDefault();
            if (target.classList.contains('ni-pop-stage-page-size')) niPopSetStagePageSize(target.value);
            else {
                const latest = niPopGetState();
                const view = niPopGetStageView(latest.nodes, latest.viewIdx);
                const active = (latest.stages || []).filter(stage => stage.enabled !== false);
                _popStagePage = niResolveTransbookStagePagination(active, {
                    page: target.value,
                    pageSize: niPopGetStagePageSize(),
                }).page;
                niPopBuildStages(latest.stages, view.stageIdx);
            }
        });

        q('ni-pop-node-list')?.addEventListener('click', e => {
            const pageBtn = e.target.closest('.ni-pop-node-page-btn');
            if (!pageBtn || pageBtn.disabled) return;
            e.preventDefault();
            e.stopPropagation();
            const page = parseInt(pageBtn.dataset.page, 10);
            if (!Number.isFinite(page)) return;
            _popNodePage = page;
            const latest = niPopGetState();
            const view = niPopGetStageView(latest.nodes, latest.viewIdx);
            niPopBuildNodes(view.nodes, latest.viewIdx, { alignActive: false });
        });
        q('ni-pop-node-list')?.addEventListener('change', e => {
            const target = e.target;
            if (target?.classList?.contains('ni-pop-node-page-size')) {
                niPopSetNodePageSize(target.value);
            } else if (target?.classList?.contains('ni-pop-node-page-current')) {
                const latest = niPopGetState();
                const view = niPopGetStageView(latest.nodes, latest.viewIdx);
                _popNodePage = niResolveStagePagination({
                    total: view.nodes.length,
                    page: target.value,
                    pageSize: niPopGetNodePageSize(),
                }).page;
                niPopBuildNodes(view.nodes, latest.viewIdx, { alignActive: false });
            }
        });
        q('ni-pop-node-list')?.addEventListener('keydown', e => {
            if (e.key !== 'Enter') return;
            const target = e.target;
            if (!target?.classList?.contains('ni-pop-node-page-size') && !target?.classList?.contains('ni-pop-node-page-current')) return;
            e.preventDefault();
            if (target.classList.contains('ni-pop-node-page-size')) niPopSetNodePageSize(target.value);
            else {
                const latest = niPopGetState();
                const view = niPopGetStageView(latest.nodes, latest.viewIdx);
                _popNodePage = niResolveStagePagination({
                    total: view.nodes.length,
                    page: target.value,
                    pageSize: niPopGetNodePageSize(),
                }).page;
                niPopBuildNodes(view.nodes, latest.viewIdx, { alignActive: false });
            }
        });

        const niPopMoveInStage = (delta) => {
            const { nodes } = niPopGetState();
            const view = niPopGetStageView(nodes, _popCurIdx);
            const localIdx = view.nodes.findIndex(n => (n._globalIdx ?? -1) === _popCurIdx);
            const nextNode = view.nodes[localIdx + delta];
            if (nextNode) niPopSetActive(nextNode._globalIdx);
        };

        q('ni-pop-btn-up')?.addEventListener('click', () => {
            niPopMoveInStage(-1);
        });
        q('ni-pop-btn-down')?.addEventListener('click', () => {
            niPopMoveInStage(1);
        });

        q('ni-pop-btn-pause')?.addEventListener('click', () => {
            if (typeof window.niTbTogglePaused === 'function') {
                window.niTbTogglePaused();
                return;
            }
            const runtime = (typeof window._niS !== 'undefined') ? window._niS : null;
            if (runtime) {
                runtime.tbPaused = !runtime.tbPaused;
                const paused = !!runtime.tbPaused;
                q('ni-pop-btn-pause')?.classList.toggle('paused', paused);
                const txt = q('ni-pop-pause-txt');
                if (txt) txt.textContent = paused ? '恢复' : '暂停';
            }
        });

        q('ni-pop-btn-pick')?.addEventListener('click', () => {
            niPopTogglePickMode();
        });

        q('ni-pop-btn-pick-go')?.addEventListener('click', () => {
            niPopConfirmPickSelection();
        });

        q('ni-pop-btn-judge')?.addEventListener('click', () => {
            niPopRunNodeJudge();
        });

        q('ni-pop-btn-infer')?.addEventListener('click', () => {
            if (_popInferring) return;
            _popInferring = true;
            const btn = q('ni-pop-btn-infer');
            const lbl = q('ni-pop-infer-lbl');
            if (btn) btn.classList.add('loading');
            if (lbl) lbl.textContent = '推演中…';
            q('ni-pop-infer-sec')?.classList.remove('vis');
            // 调用主插件推演函数
            const doInfer = window.niTbGenerateInfer || window.niTbDoInfer || window.niDoInfer;
            if (typeof doInfer === 'function') {
                doInfer().then(() => niPopInferDone(btn, lbl)).catch(() => niPopInferDone(btn, lbl));
            } else {
                setTimeout(() => niPopInferDone(btn, lbl), 1200);
            }
        });

        q('ni-pop-infer-tog')?.addEventListener('click', () => {
            _popInferExp = !_popInferExp;
            q('ni-pop-infer-items')?.classList.toggle('vis', _popInferExp);
            const chev = q('ni-pop-infer-chev')?.querySelector('span');
            if (chev) chev.className = _popInferExp ? 'ni-arr-us' : 'ni-arr-ds';
        });

        q('ni-pop-infer-items')?.addEventListener('click', (e) => {
            const item = e.target.closest('.ni-infer-item');
            if (!item) return;
            const desc = niApplyUserSubstitution(item?.dataset.desc || '');
            const ta = document.getElementById('send_textarea') || document.querySelector('#send_textarea');
            if (ta) {
                ta.value = desc;
                ta.dispatchEvent(new Event('input', { bubbles: true }));
                ta.focus();
            }
            niInjRecInput(desc, { title: item.querySelector('.ni-infer-title')?.textContent?.trim() || '' });
        });
    }

    function niPopInferDone(btn, lbl) {
        _popInferring = false;
        if (btn) btn.classList.remove('loading');
        if (lbl) lbl.textContent = '✦ 重新推演';
        // 从主插件读取推演结果：优先从 window._niS，兼容旧路径
        const _S = (typeof window._niS !== 'undefined') ? window._niS
            : ((typeof extension_settings !== 'undefined' && typeof EXT_NAME !== 'undefined')
               ? extension_settings[EXT_NAME] : null);
        const results = _S?.tbLastInfer;
        if (Array.isArray(results) && results.length) {
            const items = q('ni-pop-infer-items');
            if (items) {
                items.innerHTML = '';
                results.forEach((d, i) => {
                    const tagMap = { canon:'ni-itag-canon', diverge:'ni-itag-diverge', break:'ni-itag-break' };
                    const title = niApplyUserSubstitution(d.title || '');
                    const desc = niApplyUserSubstitution(d.desc || d.description || '');
                    const el = document.createElement('div');
                    el.className = 'ni-infer-item ni-fade-in';
                    el.dataset.desc = desc;
                    el.innerHTML =
                        '<div class="ni-infer-idx">' + (i+1) + '</div>' +
                        '<div class="ni-infer-body">' +
                          '<span class="ni-infer-tag ' + (tagMap[d.tag] || 'ni-itag-canon') + '">' + niPopEsc(d.tagLabel || d.tl || d.label || '') + '</span>' +
                          '<div class="ni-infer-title">' + niPopEsc(title) + '</div>' +
                          '<div class="ni-infer-desc">' + niPopEsc(desc) + '</div>' +
                        '</div>';
                    items.appendChild(el);
                });
                _popInferExp = true;
                items.classList.add('vis');
            }
            q('ni-pop-infer-sec')?.classList.add('vis');
            const chev = q('ni-pop-infer-chev')?.querySelector('span');
            if (chev) chev.className = 'ni-arr-us';
        }
    }

    // ── 响应设置变化：tbDisplayPopup 打钩时显示 FAB ──
    function niPopSyncVisibility() {
        const S = (typeof extension_settings !== 'undefined' && typeof EXT_NAME !== 'undefined')
            ? extension_settings[EXT_NAME] : null;
        const show = !!(S?.transBookMode && S?.tbDisplayPopup);
        niPopSetVisible(show);
    }
    window.niPopSyncVisibility = niPopSyncVisibility;

    // ── 节点自动判定（AI 只给建议，用户确认后才归档）──────────────
    // 「AI 判定当前节点」会取当前注入节点 + 最近对话，交给清洗 API 判定
    // 是否完成，并给出原文依据；只有用户点「确认归档」才会调用 niTbToggleCheck。
    // v1.1.23：判定按钮并进选取行，提示共用 #ni-pop-pick-hint；传空文本时还原选取行默认提示
    function niPopJudgeSetHint(text, tone = '') {
        const el = q('ni-pop-pick-hint');
        if (!el) return;
        const msg = String(text || '').trim();
        if (!msg) { niPopSyncPickUI(); return; }
        el.textContent = msg;
        el.className = 'ni-pick-hint' + (tone ? ' ' + tone : '');
    }

    function niPopClearJudgeResult() {
        _popJudge = null;
        const box = q('ni-pop-judge-res');
        if (box) { box.innerHTML = ''; box.classList.remove('vis'); }
        const lbl = q('ni-pop-judge-lbl');
        if (lbl) lbl.textContent = '🔍 AI 判定当前节点';
        q('ni-pop-btn-judge')?.classList.remove('loading');
        niPopJudgeSetHint('');
    }

    function niPopParseJudgeResponse(raw) {
        let text = String(raw || '').trim();
        text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        const start = text.indexOf('{');
        const end = text.lastIndexOf('}');
        if (start >= 0 && end > start) text = text.slice(start, end + 1);
        return JSON.parse(text);
    }

    function niPopTailClip(text, max) {
        const t = String(text || '').trim();
        if (t.length <= max) return t;
        // 保留结尾：事件的发生与结果通常在回复末尾，截头会漏掉刚发生的剧情导致判定滞后。
        return '……（前略）' + t.slice(-max);
    }

    // 判定依据文本归一化：忽略空白与标点，便于在楼层里定位原文片段
    function niPopNormEvidence(text) {
        return String(text ?? '').toLowerCase()
            .replace(/[\s，。！？；：、“”‘’（）()《》【】\[\]…—,.!?;:'"_\-·~～]+/g, '');
    }

    // AI 没给出可定位原文时，用最新楼层的结尾片段做兜底依据（楼层被删/改写后同样能发现）
    function niPopFloorSnippet(mes) {
        const t = String(mes || '').trim().replace(/\s+/g, ' ');
        return t.length > 60 ? t.slice(-60) : t;
    }

    function niPopFloorLabel(floor) {
        return floor == null ? '未定位到楼层' : `第 ${floor} 楼`;
    }

    function niPopBuildJudgePrompt(node, recentText) {
        const lines = [];
        lines.push('你是一名严谨的剧情核对员。请只根据「最近对话」，判断「当前剧情节点」是否已经完成。');
        lines.push('');
        lines.push('【判定规则】');
        lines.push('1. completed=true：最近对话里已经切实发生了本节点的核心事件（或节点描述的结果已经出现）。跨越多轮才算发生也可以。');
        lines.push('2. 只是出现人名、地名、标题里的词，或角色只是在计划、想去、提到、假设，不算完成。');
        lines.push('3. 语义等价即可，不要求逐字一致；但 evidence 必须是最近对话里的原文短句。');
        lines.push('4. evidence 为 1–3 条能证明结论的原文摘抄（每条不超过 80 字）；completed=false 时可以是空数组。');
        lines.push('5. 不确定时 completed=false，并在 reason 中说明还缺什么。');
        lines.push('6. 若最近对话显示剧情已明显偏离原著、本节点的核心事件已不可能再发生（如关键人物已死亡、离场，或事件前提被推翻），同样判 completed=true，并在 reason 里注明「已偏离」，避免剧情推进被卡住。');
        lines.push('7. 只输出一个 JSON 对象，不要代码块、不要其他文字。字段：completed（true 或 false）、confidence（"high" | "medium" | "low"）、reason（1–2 句中文理由）、evidence（字符串数组）。');
        lines.push('');
        lines.push('【当前剧情节点】');
        lines.push('标题：' + (node?.title || '（无标题）'));
        const body = String(node?.body || node?.desc || node?.description || node?.content || '').trim();
        lines.push('概括：' + (body || '（无）'));
        const typeMap = { main: '主线', sub: '支线', pivot: '关键转折' };
        const typeText = node?.typeLabel || typeMap[node?.type] || node?.type || '';
        if (typeText) lines.push('类型：' + typeText);
        if (node?.time) lines.push('时间：' + node.time);
        if (node?.location) lines.push('地点：' + node.location);
        const subNotes = Array.isArray(node?.sub_notes) ? node.sub_notes.filter(Boolean) : [];
        if (subNotes.length) {
            lines.push('事件清单：');
            subNotes.forEach((s, i) => lines.push((i + 1) + '. ' + s));
        }
        lines.push('');
        lines.push('【最近对话】');
        lines.push(recentText);
        lines.push('');
        lines.push('请直接输出 JSON 判定结果。');
        return lines.join('\n');
    }

    function niPopRenderJudgeResult(d, { restored = false } = {}) {
        const box = q('ni-pop-judge-res');
        if (!box) return;
        const ok = !!d.completed;
        const confLbl = { high: '高', medium: '中', low: '低' }[String(d.confidence || '').toLowerCase()] || '';
        const ev = Array.isArray(d.evidenceItems) && d.evidenceItems.length
            ? d.evidenceItems.slice(0, 5)
            : (Array.isArray(d.evidence) ? d.evidence.slice(0, 5).map(text => ({ text, floor: null })) : []);
        let html = '';
        html += '<div class="ni-jr-hd ' + (ok ? 'done' : 'todo') + '">' + (ok ? '✅ AI 判定：已完成「' : '⏳ AI 判定：尚未完成「') + niPopEsc(d.title) + '」</div>';
        if (confLbl) html += '<div class="ni-jr-conf">置信度：' + confLbl + '</div>';
        if (d.reason) html += '<div class="ni-jr-reason">' + niPopEsc(d.reason) + '</div>';
        if (ev.length) {
            html += '<div class="ni-jr-ev-title">原文依据（点楼层号可回看）</div><ul class="ni-jr-ev">' + ev.map(item =>
                '<li>「' + niPopEsc(item.text) + '」' + (item.floor != null
                    ? '<button type="button" class="ni-jr-ev-floor" data-floor="' + item.floor + '" title="跳到第 ' + item.floor + ' 楼">第 ' + item.floor + ' 楼</button>'
                    : '<span class="ni-jr-ev-floor">未定位到楼层</span>') + '</li>'
            ).join('') + '</ul>';
        }
        if (ok) {
            const floors = Array.isArray(d.evidenceFloors) ? d.evidenceFloors : [];
            html += '<div class="ni-jr-note">确认归档后会记住这些楼层作为依据' + (floors.length ? '（' + floors.map(niPopFloorLabel).join('、') + '）' : '') +
                '；之后这些楼层被删除、重新生成或改写，判定会自动失效，节点恢复为未完成。' +
                (restored ? ' 这是之前保留的判定结果；若之后又有新对话，可重新点「AI 判定当前节点」。' : '') + '</div>';
        } else if (restored) {
            html += '<div class="ni-jr-note">这是之前保留的判定结果；继续对话后可重新点「AI 判定当前节点」。</div>';
        }
        html += '<div class="ni-jr-foot">';
        if (ok) html += '<button type="button" class="ni-jr-act primary" id="ni-pop-judge-apply">✓ 确认归档这条节点</button>';
        html += '<button type="button" class="ni-jr-act" id="ni-pop-judge-close">' + (ok ? '先不归档' : '关闭') + '</button>';
        if (!ok) html += '<span class="ni-jr-note">若你认为已完成，可点节点右侧的 ✓ 手动归档。</span>';
        html += '</div>';
        box.innerHTML = html;
        box.classList.add('vis');
        box.querySelectorAll('.ni-jr-ev-floor[data-floor]').forEach(btn => {
            btn.addEventListener('click', () => {
                niPopClose();
                window.niScrollToFloor(Number(btn.dataset.floor));
            });
        });
        box.querySelector('#ni-pop-judge-apply')?.addEventListener('click', () => { niPopApplyJudgeArchive(); });
        box.querySelector('#ni-pop-judge-close')?.addEventListener('click', () => { niPopClearJudgeResult(); });
    }

    async function niPopApplyJudgeArchive() {
        if (_popJudgeBusy || !_popJudge) return;
        const judge = _popJudge;
        const allNodes = (typeof window.niGetTbNodes === 'function') ? window.niGetTbNodes() : [];
        const gi = allNodes.findIndex(n => n.id === judge.nodeId);
        if (gi < 0) { niPopJudgeSetHint('该节点已不存在，可能已被重新生成', 'err'); return; }
        if (allNodes[gi].done) { niPopJudgeSetHint('该节点已经归档了', 'ok'); niPopRender(); return; }
        if (allNodes[gi].locked) { niPopJudgeSetHint('该节点被锁定，不能归档', 'err'); return; }
        if (typeof window.niTbToggleCheck !== 'function') { niPopJudgeSetHint('主状态控制器未就绪，无法归档', 'err'); return; }
        _popJudgeBusy = true;
        const applyBtn = q('ni-pop-judge-apply');
        if (applyBtn) applyBtn.classList.add('loading');
        try {
            await window.niTbToggleCheck(gi, allNodes, {
                evidence: {
                    floors: Array.isArray(judge.evidenceFloors) ? judge.evidenceFloors : [],
                    snippets: Array.isArray(judge.evidenceSnippets) ? judge.evidenceSnippets : [],
                    at: Date.now(),
                },
            });
            niPopClearJudgeResult();
            niPopRender();
            niPopJudgeSetHint('已归档「' + (judge.title || '该节点') + '」' +
                (Array.isArray(judge.evidenceFloors) && judge.evidenceFloors.length ? '，依据 ' + judge.evidenceFloors.map(niPopFloorLabel).join('、') : ''), 'ok');
        } catch (e) {
            console.warn('[NI] AI 判定后归档失败:', e);
            niPopJudgeSetHint('归档失败：' + String((e && e.message) || e || '未知错误'), 'err');
        } finally {
            _popJudgeBusy = false;
        }
    }

    async function niPopRunNodeJudge() {
        await niPopJudgeCore({ auto: false });
    }

    // ── 自动判定（设置开关 tbAutoJudge，默认关）─────────────────
    // 每轮 AI 回复完成后（CHARACTER_MESSAGE_RENDERED）自动运行一次判定：
    // · 静默执行，弹窗未打开时不打扰；判定未完成时什么都不发生。
    // · 判定为已完成时自动打开留台单并展示结果卡，由用户点「确认归档这条节点」
    //   或「先不归档」——确认后 niTbToggleCheck 会自动前移注入节点并排队
    //   推进提示词（下一轮生效），取消则维持原状。
    // · 同一条 AI 楼层只判一次（楼层号防重），归档/切换后 floor 会前进，
    //   新节点在新楼层出现后再判。
    let _popAutoJudgeLastFloor = -1;
    let _popAutoJudgeTimer = null;

    function niPopAutoJudgeFromAiMessage(messageId) {
        // 延迟到渲染稳定后再取楼层与节点，避免消息中途 state 不一致
        if (_popAutoJudgeTimer) clearTimeout(_popAutoJudgeTimer);
        _popAutoJudgeTimer = setTimeout(() => {
            _popAutoJudgeTimer = null;
            niPopJudgeCore({ auto: true, messageId });
        }, 2500);
    }

    async function niPopJudgeCore({ auto = false, messageId = null } = {}) {
        const _S = (typeof window._niS !== 'undefined') ? window._niS : null;
        const cfg = (typeof extension_settings !== 'undefined' && typeof EXT_NAME !== 'undefined')
            ? extension_settings[EXT_NAME] : null;
        const allowed = auto
            ? !!(cfg?.tbAutoJudge && !_S?.tbPaused)
            : true;
        if (!allowed) return;
        if (_popJudgeBusy) return;
        const allNodes = (typeof window.niGetTbNodes === 'function') ? window.niGetTbNodes() : [];
        let node = null;
        try { node = (typeof window.niTbGetInjectionNode === 'function') ? window.niTbGetInjectionNode(allNodes) : null; } catch (e) { console.warn('[NI] AI 判定取当前节点失败:', e); }
        const gi = node ? allNodes.findIndex(n => n.id === node.id) : -1;
        if (!node || gi < 0) { if (!auto) niPopJudgeSetHint('没有可判定的节点（请先在穿书模式中建立节点）', 'err'); return; }
        if (node.done) { if (!auto) niPopJudgeSetHint('当前阶段已全部归档，没有待判定的节点', 'ok'); return; }
        if (node.locked) { if (!auto) niPopJudgeSetHint('当前节点被锁定，不能判定归档', 'err'); return; }
        const ctx = (typeof getContext === 'function') ? getContext() : null;
        // 带楼层号的对话列表：判定依据要标注到具体楼层，归档后据此判断楼层是否被删/改写
        const allFloors = Array.isArray(ctx?.chat) ? ctx.chat : [];
        const msgs = allFloors
            .map((m, floor) => ({ m, floor }))
            .filter(({ m }) => m?.mes && String(m.mes).trim());
        if (!msgs.length) { if (!auto) niPopJudgeSetHint('还没有对话记录，无法判定', 'err'); return; }

        // 自动判定防重：以触发楼层号 + 该楼层内容长度为指纹，同一楼层只判一次；
        // 重新生成（roll）后楼层内容变化，指纹不同，会重新判定。
        if (auto) {
            const floors = ctx?.chat || [];
            const floorIdx = Number.isInteger(messageId) && messageId >= 0 && messageId < floors.length
                ? messageId
                : floors.length - 1;
            const lastMes = String(floors[floorIdx]?.mes || '');
            const floorKey = floorIdx + ':' + lastMes.length;
            if (floorKey === _popAutoJudgeLastFloor) return;
            _popAutoJudgeLastFloor = floorKey;
        }

        if (!auto) {
            niPopClearJudgeResult();
        }
        _popJudgeBusy = true;
        const btn = q('ni-pop-btn-judge');
        const lbl = q('ni-pop-judge-lbl');
        if (!auto) {
            if (btn) btn.classList.add('loading');
            if (lbl) lbl.textContent = '判定中…';
            niPopJudgeSetHint('AI 正在对照最近对话判断…');
        }
        try {
            // 以 AI 回复为主（用户消息多为「继续」类指令，会稀释判定信号），窗口放宽到
            // 最近 10 条、每条保留结尾 1600 字，总体上限 12000 字。
            const judgeCfg = (typeof extension_settings !== 'undefined' && extension_settings[EXT_NAME]) || {};
            const judgeAiOnly = judgeCfg.devAiOnly !== false;
            const aiMsgs = msgs.filter(({ m }) => !m.is_user);
            const judgeMsgs = (judgeAiOnly && aiMsgs.length >= 2) ? aiMsgs : msgs;
            const judgeParts = judgeMsgs.slice(-10).map(({ m }) => (m.is_user ? '[用户] ' : '[AI] ') + niPopTailClip(m.mes, 1600));
            let recentText = '';
            for (let i = judgeParts.length - 1; i >= 0; i--) {
                recentText = recentText ? judgeParts[i] + '\n\n' + recentText : judgeParts[i];
                if (recentText.length > 12000 && i > 0) {
                    recentText = '……（更早的对话略）\n\n' + recentText;
                    break;
                }
            }
            const prompt = niPopBuildJudgePrompt(node, recentText);
            const raw = await callCleanApi([{ role: 'user', content: niApplyUserSubstitution(prompt) }]);
            let data;
            try { data = niPopParseJudgeResponse(raw); } catch (pe) {
                throw new Error('AI 返回不是可解析的 JSON：' + String(raw || '').replace(/\s+/g, ' ').slice(0, 160));
            }
            if (!data || typeof data !== 'object') throw new Error('AI 返回为空');
            const completed = data.completed === true || data.completed === 'true' || data.completed === 1;
            const evidence = (Array.isArray(data.evidence) ? data.evidence : (typeof data.evidence === 'string' ? [data.evidence] : []))
                .map(s => String(s || '').trim()).filter(Boolean).slice(0, 5)
                .map(s => s.length > 300 ? s.slice(0, 300) + '…' : s);
            // 给每条原文依据定位楼层（从最新楼层往前找）；都定位不到时退回触发判定的最新楼层
            const recentFloors = judgeMsgs.slice(-10);
            const evidenceItems = evidence.map(text => {
                const key = niPopNormEvidence(text);
                let floor = null;
                if (key.length >= 4) {
                    for (let k = recentFloors.length - 1; k >= 0; k--) {
                        if (niPopNormEvidence(recentFloors[k].m.mes).includes(key)) { floor = recentFloors[k].floor; break; }
                    }
                }
                return { text, floor };
            });
            const matchedFloors = evidenceItems.map(item => item.floor).filter(floor => floor != null);
            const fallbackFloor = recentFloors.length ? recentFloors[recentFloors.length - 1].floor : null;
            const evidenceFloors = matchedFloors.length ? [...new Set(matchedFloors)] : (fallbackFloor != null ? [fallbackFloor] : []);
            const result = {
                gi, nodeId: node.id, title: node.title || '',
                completed,
                confidence: String(data.confidence || '').toLowerCase(),
                reason: String(data.reason || data.explanation || '').trim(),
                evidence,
                evidenceItems,
                evidenceFloors,
                // 归档时随节点保存的依据片段：优先用已定位到楼层的原文，定位不到就用最新楼层的结尾片段
                evidenceSnippets: matchedFloors.length
                    ? evidenceItems.filter(item => item.floor != null).map(item => item.text)
                    : (fallbackFloor != null ? niPopFloorSnippet(allFloors[fallbackFloor]?.mes) : []),
                auto,
            };
            if (auto && !completed) {
                // 未完成：静默，不打扰用户
                return;
            }
            _popJudge = result;
            if (auto) {
                // 自动判定命中：打开留台单展示结果卡，等用户确认或取消。
                // niPopRender 会把保留的旧结果卡恢复出来，所以先完成全部 UI 切换，最后再挂上新结果并渲染。
                if (!_popOpen) niPopOpen();
                niPopSetPage('node', { render: false });
                _popJudge = result;
                niPopRenderJudgeResult(_popJudge);
            } else {
                niPopRenderJudgeResult(_popJudge);
            }
            niPopJudgeSetHint(completed ? 'AI 说已完成；确认后才会归档' : 'AI 说尚未完成；可继续对话后再判', completed ? 'ok' : '');
        } catch (e) {
            console.warn('[NI] AI 节点判定失败:', e);
            _popJudge = null;
            if (!auto) {
                const msg = String((e && e.message) || e || '未知错误').replace(/\s+/g, ' ').slice(0, 200);
                niPopJudgeSetHint('判定失败：' + msg, 'err');
            }
        } finally {
            _popJudgeBusy = false;
            if (!auto) {
                if (btn) btn.classList.remove('loading');
                if (lbl) lbl.textContent = _popJudge ? '🔍 重新判定' : '🔍 AI 判定当前节点';
            }
        }
    }
    window.niPopAutoJudgeFromAiMessage = niPopAutoJudgeFromAiMessage;
    window.niPopResetAutoJudgeFloor = () => { _popAutoJudgeLastFloor = -1; _popJudge = null; };

    // ── 注入弹窗 CSS 到 document.head──
    // ── 本插件为 ES Module，直接运行在酒馆主页面，document/window 即主页面 ──
    const _niPopDoc = document;
    const _niPopWin = window;

    // ── 注入弹窗 CSS 到主页面 document.head ──
    // 酒馆的 renderExtensionTemplateAsync 会用 DOMPurify 清洗模板并删掉 <style> 标签，
    // 所以书页弹窗（留台单）的全部样式都必须在这里用 JS 注入，不能写在 template.html 里。
    function niPopInjectCSS() {
        if (_niPopDoc.getElementById('ni-popup-injected-css')) return;
        const style = _niPopDoc.createElement('style');
        style.id = 'ni-popup-injected-css';
        style.textContent = `#ni-fab{position:fixed !important;display:none !important;align-items:center !important;justify-content:center !important;gap:6px;height:36px !important;min-width:44px !important;padding:0 14px 0 10px !important;border-radius:999px !important;z-index:2147483647 !important;cursor:grab;user-select:none;background:var(--pop-paper,#FAF4E6) !important;color:var(--pop-ink,#3A2E24) !important;border:1px solid var(--pop-rule,#D9CDB6) !important;box-shadow:0 6px 20px rgba(40,25,10,.22) !important;font-size:13px !important;font-weight:600 !important;white-space:nowrap;visibility:visible !important;opacity:1 !important;pointer-events:auto !important;transition:transform .22s cubic-bezier(.34,1.56,.64,1),box-shadow .22s}
#ni-fab.open{background:var(--pop-paper-deep,#F3EAD8) !important;box-shadow:0 8px 24px rgba(40,25,10,.28) !important}
#ni-fab:active{cursor:grabbing}
#ni-fab svg{pointer-events:none !important;display:block !important;flex-shrink:0}
#ni-fab-stage{white-space:nowrap}
#ni-fab-ring{display:none !important}
#ni-popup-wrap{position:fixed !important;left:0 !important;top:0 !important;width:100vw !important;height:100vh !important;z-index:2147483645 !important;pointer-events:none;display:flex;align-items:center;justify-content:center;padding:28px;box-sizing:border-box}
#ni-popup-overlay{position:absolute;inset:0;background:rgba(34,26,18,.48);backdrop-filter:blur(3px);cursor:pointer;display:none}
#ni-popup-wrap{
  --pop-paper:#FAF4E6;--pop-paper-deep:#F0E7D4;--pop-paper-edge:#DFD3BB;
  --pop-ink:#3A2E24;--pop-ink-2:#6B5D4E;--pop-ink-3:#8F8273;--pop-rule:#D9CDB6;
  --pop-accent:#3F7D6B;--pop-accent-soft:rgba(63,125,107,.12);
  --pop-warn:#C75B3A;--pop-warn-soft:rgba(199,91,58,.14);
  --pop-ok:#6B8E3E;--pop-ok-soft:rgba(107,142,62,.14);
  --pop-pivot:#B4713F;--pop-pivot-soft:rgba(180,113,63,.14);
  --pop-accent-text:#3F7D6B;--pop-warn-text:#C75B3A;--pop-ok-text:#5A7A32;--pop-pivot-text:#9A6033;
  --pop-serif:"Noto Serif SC","Source Han Serif SC","Songti SC","SimSun",Georgia,serif;
  --pop-sans:var(--font-sans,"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif);
  position:fixed !important;left:0 !important;top:0 !important;width:100vw !important;height:100vh !important;z-index:2147483645 !important;
  pointer-events:none;display:flex;align-items:center;justify-content:center;padding:28px;box-sizing:border-box;
  font-family:var(--pop-sans);color:var(--pop-ink);font-size:14px;line-height:1.5;
}
#ni-fab{position:fixed;display:none;align-items:center;justify-content:center;gap:6px;height:36px;min-width:44px;padding:0 14px 0 10px;border-radius:999px;z-index:2147483647;cursor:grab;user-select:none;background:var(--pop-paper,#FAF4E6);color:var(--pop-ink,#3A2E24);border:1px solid var(--pop-rule,#D9CDB6);box-shadow:0 6px 20px rgba(40,25,10,.22);font-size:13px;font-weight:600;white-space:nowrap;transition:transform .22s cubic-bezier(.34,1.56,.64,1),box-shadow .22s}
#ni-fab.open{background:var(--pop-paper-deep,#F3EAD8);box-shadow:0 8px 24px rgba(40,25,10,.28)}
#ni-fab:active{cursor:grabbing}
#ni-fab svg{pointer-events:none;display:block;flex-shrink:0}
#ni-fab-stage{white-space:nowrap}
#ni-fab-ring{display:none}
#ni-popup-overlay{position:absolute;inset:0;background:rgba(34,26,18,.48);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);cursor:pointer;display:none}
.ni-popup-panel{pointer-events:auto;position:relative;width:min(1120px,100%);height:min(740px,100%);max-height:none;display:none;flex-direction:column;background:var(--pop-paper);color:var(--pop-ink);border-radius:10px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.45),0 0 0 1px rgba(0,0,0,.12),inset 0 0 0 1px var(--pop-glow,rgba(255,255,255,.5));transform-origin:center center;transform:scale(.96);opacity:0;transition:transform .28s cubic-bezier(.2,.8,.2,1),opacity .2s ease}
.ni-popup-panel.vis{transform:scale(1);opacity:1}
/* 右上角关闭按钮（点遮罩或按 Esc 也可关闭） */
.ni-pop-close{position:absolute;top:9px;right:11px;z-index:6;width:32px;height:32px;padding:0;border-radius:50%;border:1px solid var(--pop-rule);background:var(--pop-paper);color:var(--pop-ink-2);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .15s;box-shadow:0 1px 2px rgba(0,0,0,.08)}
.ni-pop-close:hover{border-color:var(--pop-accent);color:var(--pop-accent-text);background:var(--pop-accent-soft)}
.ni-pop-close svg{display:block;pointer-events:none}
.ni-book-right .ni-book-head{padding-right:46px}
/* 一本摊开的书：左右两页 + 书脊 */
.ni-book{flex:1;min-height:0;display:flex;position:relative}
.ni-book-spine{flex:0 0 2px;background:linear-gradient(180deg,transparent,var(--pop-paper-edge) 6%,var(--pop-paper-edge) 94%,transparent);position:relative;z-index:1}
.ni-book-page{flex:1 1 0;min-width:0;min-height:0;display:flex;flex-direction:column;padding:16px 24px 12px;position:relative;background-image:radial-gradient(rgba(90,70,40,.035) 1px,transparent 1px);background-size:5px 5px}
.ni-book-left{padding-right:30px;box-shadow:inset -22px 0 26px -24px rgba(60,40,20,.45)}
.ni-book-right{padding-left:30px;box-shadow:inset 22px 0 26px -24px rgba(60,40,20,.45)}
.ni-book-page.ni-book-off{display:none}
.ni-book-head{display:flex;align-items:baseline;gap:12px;padding-bottom:8px;margin-bottom:10px;border-bottom:1px solid var(--pop-rule);flex-wrap:wrap;flex-shrink:0}
.ni-book-kicker{font-family:var(--pop-serif);font-size:12px;letter-spacing:.32em;color:var(--pop-ink-3)}
.ni-book-title{font-family:var(--pop-serif);font-size:22px;font-weight:600;color:var(--pop-ink);letter-spacing:.06em;line-height:1.2}
.ni-book-sub{font-size:13px;color:var(--pop-ink-2);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.ni-book-foot{margin-top:auto;padding-top:8px;border-top:1px solid var(--pop-rule);display:flex;justify-content:space-between;gap:10px;font-size:12px;color:var(--pop-ink-3);font-variant-numeric:tabular-nums;flex-shrink:0}
.ni-book-foot b{color:var(--pop-ink-2);font-weight:600}
/* 窄屏：上下切页用的标签（宽屏隐藏） */
.ni-pop-tabs{display:flex;align-items:center;gap:6px;margin:10px 52px 0 30px;padding:4px;border:1px solid var(--pop-rule);border-radius:8px;background:var(--pop-paper-deep);flex-shrink:0}
.ni-pop-tab{flex:1;text-align:center;padding:7px 10px;border-radius:6px;font-size:14px;font-weight:600;color:var(--pop-ink-2);cursor:pointer;user-select:none;display:flex;align-items:center;justify-content:center;gap:6px;transition:background .2s,color .2s}
.ni-pop-tab.cur{background:var(--pop-paper);color:var(--pop-accent-text);box-shadow:0 1px 3px rgba(60,40,20,.12)}
.ni-pop-tab-hint{display:none}
.ni-popup-panel.ni-book-wide .ni-pop-tabs{display:none}
.ni-pop-page{display:none;flex:1;min-height:0;flex-direction:column}
.ni-pop-page.cur{display:flex;animation:ni-fadeUp .22s ease both}
.ni-popup-panel.ni-book-wide .ni-pop-page{display:flex}
/* 左页：阶段目录 */
.ni-pop-stage-row{display:flex;align-items:center;gap:8px;padding:6px 10px;margin-bottom:8px;border:1px dashed var(--pop-rule);border-radius:8px;font-size:13px;color:var(--pop-ink-2);cursor:default;flex-shrink:0}
.ni-stage-lbl{color:var(--pop-ink-3);flex-shrink:0}
.ni-stage-val{color:var(--pop-accent-text);font-weight:600;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ni-stage-drop{display:none;flex:1;min-height:0;overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--pop-paper-edge) transparent}
.ni-stage-drop.vis{display:flex;flex-direction:column}
.ni-popup-panel.ni-book-wide .ni-stage-drop{display:flex}
.ni-stage-drop::-webkit-scrollbar,.ni-node-list::-webkit-scrollbar,.ni-infer-items::-webkit-scrollbar{width:8px}
.ni-stage-drop::-webkit-scrollbar-thumb,.ni-node-list::-webkit-scrollbar-thumb,.ni-infer-items::-webkit-scrollbar-thumb{background:var(--pop-paper-edge);border-radius:8px}
.ni-stage-opt{display:flex;align-items:center;gap:10px;padding:7px 10px;font-size:14px;color:var(--pop-ink);cursor:pointer;border-bottom:1px dashed var(--pop-rule);border-left:3px solid transparent;transition:background .15s}
.ni-stage-opt:hover{background:var(--pop-paper-deep)}
.ni-stage-opt.active{background:var(--pop-accent-soft);color:var(--pop-accent-text);font-weight:600;border-left-color:var(--pop-accent)}
.ni-sdot{width:7px;height:7px;border-radius:50%;background:var(--pop-paper-edge);flex-shrink:0}
.ni-stage-opt.active .ni-sdot{background:var(--pop-accent)}
.ni-stage-opt-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ni-stage-dev{margin-left:auto;display:inline-flex;gap:8px;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.ni-stage-opt-cnt{margin-left:auto;font-size:11px;color:var(--pop-ink-3);white-space:nowrap;font-variant-numeric:tabular-nums}
.ni-stage-opt-cnt + .ni-stage-dev{margin-left:0}
.ni-stage-dev .d-ok{color:var(--pop-ok-text)}.ni-stage-dev .d-warn{color:var(--pop-warn-text)}.ni-stage-dev .d-done{color:var(--pop-ink-3)}
.ni-list-pagination{font-size:12px;color:var(--pop-ink-2);margin:4px 0}
/* 右页：剧情条目 */
.ni-col-hd{display:grid;grid-template-columns:34px 58px minmax(0,1fr) auto auto;gap:8px;padding:4px 8px 8px 12px;font-size:11px;letter-spacing:.08em;color:var(--pop-ink-3);border-bottom:1px solid var(--pop-rule);flex-shrink:0}
.ni-col-num,.ni-col-type,.ni-col-title{width:auto;flex:none}
.ni-col-title{grid-column:3}
.ni-col-status{text-align:right;grid-column:5}
.ni-node-list{flex:1;min-height:120px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--pop-paper-edge) transparent}
.ni-node-group{position:relative;border-bottom:1px solid var(--pop-rule)}
.ni-node-group::before{content:'';position:absolute;left:0;top:0;bottom:0;width:3px;background:transparent;pointer-events:none;z-index:1}
.ni-node-group.is-active-g::before{background:var(--pop-accent)}
.ni-node-row{display:grid;grid-template-columns:34px 58px minmax(0,1fr) auto auto;align-items:start;gap:8px;padding:7px 8px 6px 12px;cursor:pointer;transition:background .15s;color:var(--pop-ink)}
.ni-node-row:hover{background:var(--pop-paper-deep)}
.ni-node-row.is-active{background:var(--pop-accent-soft)}
.ni-node-row.is-done .ni-nr-title{text-decoration:line-through;opacity:.45}
.ni-node-row.is-done .ni-nr-num{opacity:.45}
.ni-nr-num{font-size:12px;color:var(--pop-ink-3);padding-top:3px;font-variant-numeric:tabular-nums}
.ni-nr-tag{display:inline-block;font-size:11px;font-weight:600;padding:2px 6px;border-radius:6px;text-align:center;letter-spacing:.04em;margin-top:1px;white-space:nowrap}
.ni-tag-main{background:var(--pop-accent-soft);color:var(--pop-accent-text)}
.ni-tag-sub{background:var(--pop-pivot-soft);color:var(--pop-pivot-text)}
.ni-tag-pivot{background:var(--pop-warn-soft);color:var(--pop-warn-text)}
.ni-nr-title-blk{min-width:0;display:flex;flex-direction:column;gap:4px}
.ni-nr-title{font-size:15px;line-height:1.4;color:var(--pop-ink);font-weight:500;word-break:break-word}
.ni-nr-meta{display:flex;flex-wrap:wrap;gap:6px}
.ni-nr-meta-item{display:inline-flex;align-items:center;gap:3px;font-size:12px;color:var(--pop-ink-2);background:var(--pop-paper-deep);border-radius:6px;padding:1px 7px;line-height:1.5}
.ni-nr-dev{display:inline-flex;align-items:center;font-size:11px;font-weight:600;padding:1px 7px;border-radius:999px;line-height:1.6;white-space:nowrap}
.ni-nr-dev-triggered{background:var(--pop-ok-soft);color:var(--pop-ok-text)}
.ni-nr-dev-blocked{background:var(--pop-warn-soft);color:var(--pop-warn-text)}
.ni-nr-dev-pending{background:var(--pop-paper-deep);color:var(--pop-ink-2)}
.ni-nr-dev-done{background:var(--pop-paper-deep);color:var(--pop-ink-2)}
.ni-nr-pick-go{grid-column:4;align-self:center;font-size:12px;padding:3px 10px;border-radius:999px;background:var(--pop-accent);color:var(--pop-on-accent,#fff);font-weight:600;letter-spacing:.04em;white-space:nowrap}
.ni-nr-pick-go.ni-nr-pick-locked{background:var(--pop-paper-deep);color:var(--pop-ink-2);font-weight:500}
.ni-nr-status{grid-column:5;justify-self:end;padding-top:2px}
.ni-nr-chk{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;border:1.5px solid var(--pop-rule);background:var(--pop-paper);font-size:12px;color:transparent;transition:all .18s;pointer-events:none}
.ni-node-row.is-active .ni-nr-chk{pointer-events:auto;border-color:var(--pop-accent)}
.ni-nr-chk.checked{background:var(--pop-accent);border-color:var(--pop-accent);color:var(--pop-on-accent,#fff)!important;text-shadow:none!important}
.ni-nr-chk .ni-nr-dot{display:inline-block}
.ni-nr-dot{display:inline-block;width:8px;height:8px;border-radius:50%}
.ni-nr-dot-green{background:var(--pop-ok);box-shadow:0 0 0 3px var(--pop-ok-soft)}
.ni-nr-dot-red{background:var(--pop-warn);box-shadow:0 0 0 3px var(--pop-warn-soft)}
.ni-node-desc{display:none;padding:2px 8px 10px 112px;font-size:13.5px;line-height:1.7;color:var(--pop-ink-2);background:var(--pop-paper-deep)}
.ni-node-desc.vis{display:block}
.ni-nd-body{color:var(--pop-ink);padding-bottom:6px;border-bottom:1px dashed var(--pop-rule);margin-bottom:6px;white-space:pre-wrap}
.ni-nd-section{display:flex;flex-direction:column;gap:3px;margin-bottom:4px}
.ni-nd-event{display:flex;align-items:flex-start;gap:8px;line-height:1.6}
.ni-nd-event-num{flex-shrink:0;width:18px;height:18px;border-radius:50%;background:var(--pop-paper-edge);color:var(--pop-ink-2);font-size:11px;display:inline-flex;align-items:center;justify-content:center;font-weight:600;margin-top:2px}
.ni-nd-foreshadow{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--pop-pivot-text);background:var(--pop-pivot-soft);border-radius:6px;padding:1px 7px;margin:2px 4px 0 0}
.ni-node-row.ni-pickable{cursor:pointer}
.ni-node-row.ni-pickable:hover{box-shadow:inset 0 0 0 1.5px var(--pop-accent)}
.ni-node-row.ni-pickable .ni-nr-chk{pointer-events:none}
.ni-node-row.ni-picked{box-shadow:inset 0 0 0 1.5px var(--pop-accent);background:var(--pop-accent-soft)}
.ni-node-row.ni-picked .ni-nr-pick-go{background:var(--pop-ok)}
.ni-pick-go-btn{display:none;flex-shrink:0;border-color:var(--pop-accent);color:var(--pop-accent-text);background:var(--pop-accent-soft)}
.ni-pick-go-btn.vis{display:inline-flex}
.ni-pick-go-btn:disabled{opacity:.45;cursor:default}
/* 右页底部操作区 */
.ni-rcp-nav{display:flex;align-items:center;gap:8px;padding:10px 0 0;margin-top:8px;border-top:1px solid var(--pop-rule);flex-shrink:0}
.ni-pop-nav-btn{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--pop-paper);border:1px solid var(--pop-rule);color:var(--pop-ink-2);cursor:pointer;transition:all .15s;flex-shrink:0}
.ni-pop-nav-btn:hover{border-color:var(--pop-accent);color:var(--pop-accent-text);background:var(--pop-accent-soft)}
.ni-pop-nav-btn.disabled{opacity:.35;pointer-events:none}
.ni-pop-nav-mid{flex:1;display:flex;align-items:center;justify-content:center;gap:10px;min-width:0}
.ni-pop-nav-prog{font-size:14px;color:var(--pop-ink-2);font-variant-numeric:tabular-nums;white-space:nowrap}
.ni-pop-nav-prog strong{color:var(--pop-ink);font-weight:700}
.ni-act-btn{display:inline-flex;align-items:center;gap:5px;padding:6px 14px;border-radius:8px;border:1px solid var(--pop-rule);background:var(--pop-paper);font-size:13.5px;color:var(--pop-ink);cursor:pointer;transition:all .15s;white-space:nowrap;font-weight:600}
.ni-act-btn:hover{border-color:var(--pop-accent);color:var(--pop-accent-text);background:var(--pop-accent-soft)}
.ni-act-btn.loading{opacity:.6;pointer-events:none}
.ni-act-btn.paused{border-color:var(--pop-pivot);color:var(--pop-pivot-text);background:var(--pop-pivot-soft)}
.ni-pick-bar{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;padding:8px 0 0;flex-shrink:0}
.ni-pick-btn{flex-shrink:0}
.ni-pick-hint{flex:1;min-width:120px;font-size:12.5px;color:var(--pop-ink-3);line-height:1.5}
.ni-pick-hint.ok{color:var(--pop-ok-text)}
.ni-pick-hint.err{color:var(--pop-warn-text)}
.ni-pick-bar.picking .ni-pick-btn{border-color:var(--pop-accent);background:var(--pop-accent);color:var(--pop-on-accent,#fff)}
.ni-judge-btn{flex-shrink:0;border-color:var(--pop-accent);color:var(--pop-accent-text);background:var(--pop-accent-soft)}
.ni-judge-res{display:none;margin-top:6px;padding:8px 10px;border:1px dashed var(--pop-rule);border-radius:8px;font-size:12.5px;line-height:1.55;color:var(--pop-ink-2);flex-shrink:0;max-height:32%;overflow-y:auto}
.ni-judge-res.vis{display:block}
.ni-jr-hd{font-size:13px;font-weight:700;margin-bottom:4px;color:var(--pop-ink)}
.ni-jr-hd.done{color:var(--pop-ok-text)}
.ni-jr-hd.todo{color:var(--pop-warn-text)}
.ni-jr-conf{font-size:12px;color:var(--pop-ink-3);margin-bottom:2px}
.ni-jr-reason{color:var(--pop-ink-2);white-space:pre-wrap}
.ni-jr-ev-title{margin-top:5px;font-weight:600;color:var(--pop-ink-2)}
.ni-jr-ev{margin:3px 0 0;padding-left:18px;color:var(--pop-ink-2)}
.ni-jr-ev li{margin:2px 0}
.ni-jr-ev-floor{display:inline-block;margin-left:6px;padding:0 8px;border-radius:999px;font-size:11px;line-height:1.6;border:1px solid var(--pop-rule);color:var(--pop-ink-2);white-space:nowrap;font-variant-numeric:tabular-nums;font-family:inherit;background:var(--pop-paper)}
button.ni-jr-ev-floor{cursor:pointer}
button.ni-jr-ev-floor:hover{border-color:var(--pop-accent);color:var(--pop-accent-text);background:var(--pop-accent-soft)}
.ni-nr-dev.ni-nr-dev-evidence{cursor:pointer;text-decoration:underline dotted;text-underline-offset:2px}
.ni-jr-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px}
.ni-jr-note{font-size:12px;color:var(--pop-ink-3)}
.ni-jr-act{display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:7px;border:1px solid var(--pop-rule);background:var(--pop-paper);color:var(--pop-ink);font-size:12px;font-weight:600;cursor:pointer;font-family:inherit}
.ni-jr-act:hover{border-color:var(--pop-accent);color:var(--pop-accent-text);background:var(--pop-accent-soft)}
.ni-jr-act.primary{border-color:var(--pop-accent);color:var(--pop-accent-text);background:var(--pop-accent-soft)}
.ni-jr-act.loading{opacity:.6;pointer-events:none}
.ni-infer-sec{display:none;margin-top:6px;border-top:1px dashed var(--pop-rule);flex-shrink:1;min-height:0;display:none}
.ni-infer-sec.vis{display:flex;flex-direction:column;max-height:34%}
.ni-infer-tog{display:flex;align-items:center;justify-content:space-between;padding:8px 0;cursor:pointer;font-size:13px;color:var(--pop-ink-2);flex-shrink:0}
.ni-infer-tog:hover{color:var(--pop-accent-text)}
.ni-infer-lbl{font-size:13px;color:inherit;letter-spacing:0}
.ni-infer-items{display:none;flex-direction:column;min-height:0;overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--pop-paper-edge) transparent}
.ni-infer-items.vis{display:flex}
.ni-infer-item{display:flex;align-items:flex-start;gap:10px;padding:8px 6px;border-bottom:1px dashed var(--pop-rule);cursor:pointer;border-radius:6px}
.ni-infer-item:last-child{border-bottom:none}
.ni-infer-item:hover{background:var(--pop-paper-deep)}
.ni-infer-idx{flex-shrink:0;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--pop-accent-text);border:1px solid var(--pop-rule);background:var(--pop-paper)}
.ni-infer-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.ni-infer-tag{display:inline-flex;align-items:center;align-self:flex-start;font-size:11px;font-weight:600;padding:1px 8px;border-radius:999px}
.ni-itag-canon{background:var(--pop-accent-soft);color:var(--pop-accent-text)}
.ni-itag-diverge{background:var(--pop-pivot-soft);color:var(--pop-pivot-text)}
.ni-itag-break{background:var(--pop-warn-soft);color:var(--pop-warn-text)}
.ni-infer-title{font-size:14px;font-weight:600;color:var(--pop-ink);line-height:1.4}
.ni-infer-desc{font-size:13px;color:var(--pop-ink-2);line-height:1.6}
.ni-rcp-footer{display:flex;gap:18px;padding:8px 0 0;margin-top:8px;border-top:1px solid var(--pop-rule);font-size:13px;color:var(--pop-ink-2);flex-shrink:0}
.ni-ft-row{display:inline-flex;gap:6px;align-items:center}
.ni-ft-row span:last-child{font-weight:700;color:var(--pop-ink);font-variant-numeric:tabular-nums}
.ni-ft-row.ni-ft-right{margin-left:auto}
.ni-arr-u,.ni-arr-d{display:inline-block;width:7px;height:7px;border:2px solid currentColor;border-width:2px 2px 0 0;border-radius:1px}
.ni-arr-u{transform:rotate(-45deg);margin-top:3px}.ni-arr-d{transform:rotate(135deg);margin-top:-2px}
.ni-arr-us,.ni-arr-ds{display:inline-block;width:6px;height:6px;border:1.5px solid currentColor;border-width:1.5px 1.5px 0 0;border-radius:1px}
.ni-arr-us{transform:rotate(-45deg);margin-top:2px}.ni-arr-ds{transform:rotate(135deg);margin-top:-1px}
@keyframes ni-fadeUp{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}
.ni-fade-in{animation:ni-fadeUp .3s ease both}
/* 窄屏（<900px）：上下单列，左页隐藏时右页占满 */
@media (max-width:899.98px){
  #ni-popup-wrap{padding:8px}
  .ni-popup-panel{width:100%;height:calc(100vh - 16px)}
  .ni-book{flex-direction:column}
  .ni-book-spine{display:none}
  .ni-book-left{padding:14px 16px 8px;box-shadow:none}
  .ni-book-right{padding:8px 16px 10px;box-shadow:none}
  .ni-book-right .ni-book-head{display:none}
  .ni-book-title{font-size:18px}
  .ni-book-foot{display:none}
  .ni-node-desc{padding-left:16px}
}`;
        _niPopDoc.head.appendChild(style);
    }

    // ── 初始化入口──
    function niPopBootstrap() {
        niPopInjectCSS();
        // ── 将 FAB、FAB-ring 和弹窗容器移动到主页面 body──
        const fabRing = document.getElementById('ni-fab-ring');
        const fab     = document.getElementById('ni-fab');
        const popWrap = document.getElementById('ni-popup-wrap');
        if (fabRing && fabRing.parentElement !== _niPopDoc.body) _niPopDoc.body.appendChild(fabRing);
        if (fab     && fab.parentElement     !== _niPopDoc.body) _niPopDoc.body.appendChild(fab);
        if (popWrap && popWrap.parentElement !== _niPopDoc.body) _niPopDoc.body.appendChild(popWrap);

        niPopInitFab();
        niPopBindEvents();
        niPopSyncVisibility();
    }

    // ── 暴露 bootstrap 供主模块在 template 插入后调用 ──
    window.niPopBootstrap = niPopBootstrap;

    // ── 监听穿书开关和弹窗选项变化，自动同步 FAB 显隐 ──
    // 直接在此处更新设置，防止 niTbInitSettingsUI 尚未调用时设置值未同步
    document.addEventListener('change', function(e) {
        if (!e.target) return;
        const _S = (typeof extension_settings !== 'undefined' && typeof EXT_NAME !== 'undefined')
            ? extension_settings[EXT_NAME] : null;
        if (e.target.id === 'ni-tb-display-popup') {
            if (_S) {
                _S.tbDisplayPopup = e.target.checked;
                if (e.target.checked) _S.tbDisplayStatusbar = false;
                if (typeof saveSettingsDebounced === 'function') saveSettingsDebounced();
            }
            niPopSyncVisibility();
        } else if (e.target.id === 'ni-tb-chk') {
            if (_S) {
                if (_S.pluginEnabled !== false) _S.transBookMode = e.target.checked;
                if (typeof saveSettingsDebounced === 'function') saveSettingsDebounced();
            }
            niPopSyncVisibility();
        }
    });
})();
