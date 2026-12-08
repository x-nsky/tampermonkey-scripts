// ==UserScript==
// @name         修改浏览器时区与语言（隐蔽增强版）
// @namespace    http://tampermonkey.net/
// @version      1.3
// @description  按目标时区自动匹配“本地语言 + en”，并伪造时区与 navigator 语言接口
// @match        *://*/*
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/x-nsky/tampermonkey-scripts/main/scripts/spoof-timezone-language/spoof-timezone-language.user.js
// @downloadURL  https://raw.githubusercontent.com/x-nsky/tampermonkey-scripts/main/scripts/spoof-timezone-language/spoof-timezone-language.user.js
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// ==/UserScript==

(function () {
    'use strict';

    // 预设时区及对应的“目标地区语言 + en”列表
    const PRESETS = [
        {
            label: '东京 (Asia/Tokyo) · ja + en',
            tz: 'Asia/Tokyo',
            languages: ['ja-JP', 'ja', 'en-US', 'en']
        },
        {
            label: '上海 (Asia/Shanghai) · zh-CN + en',
            tz: 'Asia/Shanghai',
            languages: ['zh-CN', 'zh', 'en-US', 'en']
        },
        {
            label: '伦敦 (Europe/London) · en-GB + en',
            tz: 'Europe/London',
            languages: ['en-GB', 'en']
        },
        {
            label: '纽约 (America/New_York) · en-US + en',
            tz: 'America/New_York',
            languages: ['en-US', 'en']
        },
        {
            label: '洛杉矶 (America/Los_Angeles) · en-US + en',
            tz: 'America/Los_Angeles',
            languages: ['en-US', 'en']
        }
    ];

    // 常见 IANA 时区前缀/名称到语言的兜底映射（目标地区语言 + en）
    const TZ_LANGUAGE_RULES = [
        { match: /^Asia\/Tokyo$/, languages: ['ja-JP', 'ja', 'en-US', 'en'] },
        { match: /^Asia\/Seoul$/, languages: ['ko-KR', 'ko', 'en-US', 'en'] },
        { match: /^Asia\/(Shanghai|Chongqing|Harbin|Urumqi)$/, languages: ['zh-CN', 'zh', 'en-US', 'en'] },
        { match: /^Asia\/(Taipei|Hong_Kong|Macau)$/, languages: ['zh-TW', 'zh', 'en-US', 'en'] },
        { match: /^Europe\/London$/, languages: ['en-GB', 'en'] },
        { match: /^Europe\/(Paris|Monaco)$/, languages: ['fr-FR', 'fr', 'en-US', 'en'] },
        { match: /^Europe\/(Berlin|Vienna|Zurich)$/, languages: ['de-DE', 'de', 'en-US', 'en'] },
        { match: /^Europe\/Madrid$/, languages: ['es-ES', 'es', 'en-US', 'en'] },
        { match: /^Europe\/Rome$/, languages: ['it-IT', 'it', 'en-US', 'en'] },
        { match: /^America\/Sao_Paulo$/, languages: ['pt-BR', 'pt', 'en-US', 'en'] },
        { match: /^America\/(Mexico_City|Argentina\/Buenos_Aires)$/, languages: ['es-419', 'es', 'en-US', 'en'] },
        { match: /^America\//, languages: ['en-US', 'en'] },
        { match: /^Australia\//, languages: ['en-AU', 'en'] }
    ];

    function inferLanguagesByTz(tz) {
        for (const rule of TZ_LANGUAGE_RULES) {
            if (rule.match.test(tz)) {
                return rule.languages.slice();
            }
        }
        return ['en-US', 'en'];
    }

    const DEFAULT_CONFIG = {
        tz: 'Asia/Tokyo',
        languages: ['ja-JP', 'ja', 'en-US', 'en']
    };

    function isValidTimeZone(tz) {
        try {
            new Intl.DateTimeFormat('en-US', { timeZone: tz });
            return true;
        } catch (e) {
            return false;
        }
    }

    function normalizeLanguages(input, fallbackTz) {
        const list = Array.isArray(input)
            ? input.map((s) => String(s).trim()).filter(Boolean)
            : String(input || '')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);

        if (list.length === 0) {
            return inferLanguagesByTz(fallbackTz);
        }

        // 确保包含 en 兜底
        const hasEn = list.some((lang) => /^en(-|$)/i.test(lang));
        if (!hasEn) {
            list.push('en-US', 'en');
        }
        return Array.from(new Set(list));
    }

    const saved = GM_getValue('tz_lang_config_v13', DEFAULT_CONFIG);
    const validTz = isValidTimeZone(saved && saved.tz) ? saved.tz : DEFAULT_CONFIG.tz;
    const config = {
        tz: validTz,
        languages: normalizeLanguages(saved && saved.languages, validTz)
    };

    // 保存原生 API 引用
    const OriginalDate = Date;
    const OriginalDateTimeFormat = Intl.DateTimeFormat;
    const originalGetTimezoneOffset = OriginalDate.prototype.getTimezoneOffset;
    const originalResolvedOptions = OriginalDateTimeFormat.prototype.resolvedOptions;
    const originalFnToString = Function.prototype.toString;

    const nativeStringMap = new WeakMap();

    function markAsNative(fn, nativeName) {
        nativeStringMap.set(fn, `function ${nativeName}() { [native code] }`);
        return fn;
    }

    const spoofedFnToString = markAsNative(function toString() {
        if (nativeStringMap.has(this)) {
            return nativeStringMap.get(this);
        }
        return originalFnToString.apply(this, arguments);
    }, 'toString');

    Object.defineProperty(Function.prototype, 'toString', {
        value: spoofedFnToString,
        writable: true,
        configurable: true
    });

    // 1. 伪造 navigator.language 与 navigator.languages
    const frozenLanguages = Object.freeze(config.languages.slice());
    const primaryLanguage = frozenLanguages[0] || 'en-US';

    const getSpoofedLanguage = markAsNative(function get() {
        return primaryLanguage;
    }, 'get language');

    const getSpoofedLanguages = markAsNative(function get() {
        return frozenLanguages.slice();
    }, 'get languages');

    try {
        Object.defineProperty(Navigator.prototype, 'language', {
            get: getSpoofedLanguage,
            configurable: true
        });
        Object.defineProperty(Navigator.prototype, 'languages', {
            get: getSpoofedLanguages,
            configurable: true
        });
    } catch (e) {
        // 部分环境若受限则忽略
    }

    // 2. 按时区动态计算 getTimezoneOffset
    const tzPartFormatterCache = new Map();
    function getPartFormatter(tz) {
        if (!tzPartFormatterCache.has(tz)) {
            tzPartFormatterCache.set(
                tz,
                new OriginalDateTimeFormat('en-CA', {
                    timeZone: tz,
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: false
                })
            );
        }
        return tzPartFormatterCache.get(tz);
    }

    function calcOffsetMinutes(dateObj, tz) {
        const ms = dateObj.getTime();
        if (Number.isNaN(ms)) {
            return originalGetTimezoneOffset.call(dateObj);
        }

        const parts = getPartFormatter(tz).formatToParts(new OriginalDate(ms));
        const map = {};
        for (const p of parts) {
            if (p.type !== 'literal') {
                map[p.type] = Number(p.value);
            }
        }

        const hour = map.hour === 24 ? 0 : map.hour;
        const asUtcMs = OriginalDate.UTC(
            map.year,
            map.month - 1,
            map.day,
            hour,
            map.minute,
            map.second
        );
        const roundedMs = Math.floor(ms / 1000) * 1000;
        return Math.round((roundedMs - asUtcMs) / 60000);
    }

    const spoofedGetTimezoneOffset = markAsNative(function getTimezoneOffset() {
        return calcOffsetMinutes(this, config.tz);
    }, 'getTimezoneOffset');

    Object.defineProperty(OriginalDate.prototype, 'getTimezoneOffset', {
        value: spoofedGetTimezoneOffset,
        writable: true,
        configurable: true
    });

    // 3. 伪造 Intl.DateTimeFormat（未显式传 locale 时默认使用目标语言首项，未显式传 timeZone 时使用目标时区）
    function SpoofedDateTimeFormat(locales, options) {
        if (!new.target) {
            return new SpoofedDateTimeFormat(locales, options);
        }

        const hasExplicitTz = Boolean(
            options && Object.prototype.hasOwnProperty.call(options, 'timeZone') && options.timeZone
        );
        const effectiveTz = hasExplicitTz ? options.timeZone : config.tz;
        const effectiveLocales = locales || frozenLanguages.slice();
        const mergedOptions = Object.assign({}, options, { timeZone: effectiveTz });

        const instance = new OriginalDateTimeFormat(effectiveLocales, mergedOptions);

        if (!hasExplicitTz) {
            const spoofedResolvedOptions = markAsNative(function resolvedOptions() {
                const res = originalResolvedOptions.call(this);
                return Object.assign({}, res, { timeZone: config.tz });
            }, 'resolvedOptions');

            Object.defineProperty(instance, 'resolvedOptions', {
                value: spoofedResolvedOptions,
                writable: true,
                configurable: true
            });
        }

        return instance;
    }

    SpoofedDateTimeFormat.prototype = OriginalDateTimeFormat.prototype;
    Object.defineProperty(SpoofedDateTimeFormat.prototype, 'constructor', {
        value: SpoofedDateTimeFormat,
        writable: true,
        configurable: true
    });
    SpoofedDateTimeFormat.supportedLocalesOf = markAsNative(function supportedLocalesOf(locales, options) {
        return OriginalDateTimeFormat.supportedLocalesOf(locales, options);
    }, 'supportedLocalesOf');

    markAsNative(SpoofedDateTimeFormat, 'DateTimeFormat');

    Object.defineProperty(Intl, 'DateTimeFormat', {
        value: SpoofedDateTimeFormat,
        writable: true,
        configurable: true
    });

    // 保存并刷新
    function applyConfig(nextTz, nextLanguages) {
        const trimmedTz = String(nextTz || '').trim();
        if (!isValidTimeZone(trimmedTz)) {
            alert(`无效的 IANA 时区名称：${trimmedTz}\n示例：Asia/Tokyo、America/New_York、Europe/London`);
            return;
        }
        const normalizedLangs = normalizeLanguages(nextLanguages, trimmedTz);
        GM_setValue('tz_lang_config_v13', {
            tz: trimmedTz,
            languages: normalizedLangs
        });
        location.reload();
    }

    PRESETS.forEach((preset) => {
        const isCurrent = config.tz === preset.tz;
        const prefix = isCurrent ? '✅ ' : '';
        GM_registerMenuCommand(`${prefix}${preset.label}`, () => {
            applyConfig(preset.tz, preset.languages);
        });
    });

    GM_registerMenuCommand(`⚙️ 自定义时区与语言 (当前: ${config.tz} / ${config.languages.join(', ')})`, () => {
        const inputTz = prompt('请输入标准 IANA 时区名称（如 Asia/Tokyo、America/New_York）：', config.tz);
        if (inputTz === null) return;

        const trimmedTz = inputTz.trim();
        if (!isValidTimeZone(trimmedTz)) {
            alert(`无效的 IANA 时区名称：${trimmedTz}`);
            return;
        }

        const suggestedLangs = inferLanguagesByTz(trimmedTz).join(', ');
        const inputLangs = prompt(
            '请输入语言列表（逗号分隔，留空则按时区自动匹配“本地语言 + en”）：',
            config.tz === trimmedTz ? config.languages.join(', ') : suggestedLangs
        );
        if (inputLangs === null) return;

        applyConfig(trimmedTz, inputLangs);
    });
})();
