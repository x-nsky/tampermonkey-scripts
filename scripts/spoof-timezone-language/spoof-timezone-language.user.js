// ==UserScript==
// @name         修改浏览器时区与语言（英语优先版）
// @namespace    http://tampermonkey.net/
// @version      1.4.2
// @description  默认将英语作为第一语言，并按目标时区匹配“en + 本地语言”；补齐 Date 取值与 WebRTC 防泄露
// @match        *://*/*
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/x-nsky/tampermonkey-scripts/main/scripts/spoof-timezone-language/spoof-timezone-language.user.js
// @downloadURL  https://raw.githubusercontent.com/x-nsky/tampermonkey-scripts/main/scripts/spoof-timezone-language/spoof-timezone-language.user.js
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// ==/UserScript==

(function () {
    'use strict';

    // 常见 IANA 时区到语言的自动推导规则（英语优先，单一数据源）
    const TZ_LANGUAGE_RULES = [
        { match: /^Asia\/Tokyo$/, languages: ['en-US', 'en', 'ja-JP', 'ja'] },
        { match: /^Asia\/Seoul$/, languages: ['en-US', 'en', 'ko-KR', 'ko'] },
        { match: /^Asia\/(Shanghai|Chongqing|Harbin|Urumqi)$/, languages: ['en-US', 'en', 'zh-CN', 'zh'] },
        { match: /^Asia\/(Taipei|Hong_Kong|Macau)$/, languages: ['en-US', 'en', 'zh-TW', 'zh'] },
        { match: /^Europe\/London$/, languages: ['en-GB', 'en'] },
        { match: /^Europe\/(Paris|Monaco)$/, languages: ['en-US', 'en', 'fr-FR', 'fr'] },
        { match: /^Europe\/(Berlin|Vienna|Zurich)$/, languages: ['en-US', 'en', 'de-DE', 'de'] },
        { match: /^Europe\/Madrid$/, languages: ['en-US', 'en', 'es-ES', 'es'] },
        { match: /^Europe\/Rome$/, languages: ['en-US', 'en', 'it-IT', 'it'] },
        { match: /^America\/Sao_Paulo$/, languages: ['en-US', 'en', 'pt-BR', 'pt'] },
        { match: /^America\/(Mexico_City|Argentina\/Buenos_Aires)$/, languages: ['en-US', 'en', 'es-419', 'es'] },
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

    // 预设由同一份规则派生，避免两份列表改漏；新增首尔
    const PRESET_DEFS = [
        { label: '东京 (Asia/Tokyo) · en + ja', tz: 'Asia/Tokyo' },
        { label: '首尔 (Asia/Seoul) · en + ko', tz: 'Asia/Seoul' },
        { label: '上海 (Asia/Shanghai) · en + zh-CN', tz: 'Asia/Shanghai' },
        { label: '伦敦 (Europe/London) · en-GB + en', tz: 'Europe/London' },
        { label: '纽约 (America/New_York) · en-US + en', tz: 'America/New_York' },
        { label: '洛杉矶 (America/Los_Angeles) · en-US + en', tz: 'America/Los_Angeles' }
    ];
    const PRESETS = PRESET_DEFS.map((d) => ({
        label: d.label,
        tz: d.tz,
        languages: inferLanguagesByTz(d.tz)
    }));

    const DEFAULT_CONFIG = {
        tz: 'Asia/Tokyo',
        languages: ['en-US', 'en', 'ja-JP', 'ja']
    };

    function isValidTimeZone(tz) {
        try {
            new Intl.DateTimeFormat('en-US', { timeZone: tz });
            return true;
        } catch (e) {
            return false;
        }
    }

    function dedupeCaseInsensitive(list) {
        const seen = new Set();
        const out = [];
        for (const item of list) {
            const key = String(item).toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                out.push(item);
            }
        }
        return out;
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

        // 强制英语置顶：把所有 en 变体抽出来放最前面（保留 en-GB / en-US 等原有顺序），
        // 再补一个兜底 en，最后才是非英语。这样自定义输入 ja, en 也不会变成 ja 优先。
        const enParts = list.filter((lang) => /^en(-|$)/i.test(lang));
        const nonEnParts = list.filter((lang) => !/^en(-|$)/i.test(lang));
        let merged;
        if (enParts.length === 0) {
            merged = ['en-US', 'en'].concat(nonEnParts);
        } else {
            merged = enParts.slice();
            if (!merged.some((lang) => /^en$/i.test(lang))) {
                merged.push('en');
            }
            merged = merged.concat(nonEnParts);
        }
        return dedupeCaseInsensitive(merged);
    }

    const WEBRTC_KEY = 'spoof_webrtc_enabled_v142';
    let webrtcEnabled = true;
    try {
        webrtcEnabled = GM_getValue(WEBRTC_KEY, true);
    } catch (e) {
        webrtcEnabled = true;
    }

    // 使用 v14 存储键，确保旧缓存不会继续覆盖为日语优先；顺手清理 v13 旧键
    const STORAGE_KEY = 'tz_lang_config_v14';
    const OLD_STORAGE_KEY = 'tz_lang_config_v13';
    try {
        if (typeof GM_deleteValue === 'function') {
            GM_deleteValue(OLD_STORAGE_KEY);
        }
    } catch (e) {
        // 清理失败不影响主流程
    }
    const saved = GM_getValue(STORAGE_KEY, DEFAULT_CONFIG);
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
    const originalDateToString = OriginalDate.prototype.toString;
    const originalDateToTimeString = OriginalDate.prototype.toTimeString;
    const originalDateToLocaleString = OriginalDate.prototype.toLocaleString;
    const originalDateToLocaleDateString = OriginalDate.prototype.toLocaleDateString;
    const originalDateToLocaleTimeString = OriginalDate.prototype.toLocaleTimeString;

    const nativeStringMap = new WeakMap();

    function markAsNative(fn, nativeName) {
        nativeStringMap.set(fn, `function ${nativeName}() { [native code] }`);
        return fn;
    }

    function defineFnName(fn, name) {
        try {
            Object.defineProperty(fn, 'name', { value: name, configurable: true });
        } catch (e) {
            // 忽略
        }
    }

    const spoofedFnToString = markAsNative(function toString() {
        if (nativeStringMap.has(this)) {
            return nativeStringMap.get(this);
        }
        return originalFnToString.apply(this, arguments);
    }, 'toString');

    try {
        Object.defineProperty(Function.prototype, 'toString', {
            value: spoofedFnToString,
            writable: true,
            configurable: true
        });
    } catch (e) {
        // 伪装失败也不阻断后续逻辑
    }

    // 1. 伪造 navigator.language 与 navigator.languages
    // 注意：原生 descriptor 是 enumerable: true，这里要保持一致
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
            configurable: true,
            enumerable: true
        });
        Object.defineProperty(Navigator.prototype, 'languages', {
            get: getSpoofedLanguages,
            configurable: true,
            enumerable: true
        });
    } catch (e) {
        // 部分环境若受限则忽略
    }

    // 2. 按时区动态计算 getTimezoneOffset（按小时缓存，DST 切换在整点发生，安全）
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
                    hour12: false,
                    hourCycle: 'h23'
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

    const offsetCache = new Map();
    function calcOffsetMinutesCached(dateObj, tz) {
        const ms = dateObj.getTime();
        if (Number.isNaN(ms)) {
            return originalGetTimezoneOffset.call(dateObj);
        }
        const key = tz + '|' + Math.floor(ms / 3600000);
        if (offsetCache.has(key)) {
            return offsetCache.get(key);
        }
        const offset = calcOffsetMinutes(dateObj, tz);
        if (offsetCache.size > 1000) {
            offsetCache.clear();
        }
        offsetCache.set(key, offset);
        return offset;
    }

    const spoofedGetTimezoneOffset = markAsNative(function getTimezoneOffset() {
        return calcOffsetMinutesCached(this, config.tz);
    }, 'getTimezoneOffset');

    try {
        Object.defineProperty(OriginalDate.prototype, 'getTimezoneOffset', {
            value: spoofedGetTimezoneOffset,
            writable: true,
            configurable: true
        });
    } catch (e) {
        // 忽略
    }

    // 2a. 伪造 Date 取值 / 设置方法。
    // 只改 getTimezoneOffset 没用：getHours/getDate/getFullYear 等是按系统时区直接算的，
    // 不走 getTimezoneOffset，new Date().getHours() - getUTCHours() 一减就漏真实时区。
    // 做法：把 UTC 时间按伪造 offset 平移到“伪造本地时间”，再用 UTC 取值方法读。
    // getUTC* / setUTC* / getTime / setTime / toUTCString / toISOString 是 UTC 本身，不改。
    function spoofedLocalDate(dateObj) {
        const ms = dateObj.getTime();
        if (Number.isNaN(ms)) {
            return null;
        }
        const offsetMin = calcOffsetMinutesCached(dateObj, config.tz);
        return new OriginalDate(ms - offsetMin * 60000);
    }

    function defineDateGetter(name, utcGetter) {
        const fn = markAsNative(function () {
            const shifted = spoofedLocalDate(this);
            if (!shifted) {
                return NaN;
            }
            return shifted[utcGetter]();
        }, name);
        try {
            Object.defineProperty(OriginalDate.prototype, name, {
                value: fn, writable: true, configurable: true
            });
        } catch (e) {}
    }

    defineDateGetter('getHours', 'getUTCHours');
    defineDateGetter('getMinutes', 'getUTCMinutes');
    defineDateGetter('getSeconds', 'getUTCSeconds');
    defineDateGetter('getMilliseconds', 'getUTCMilliseconds');
    defineDateGetter('getDate', 'getUTCDate');
    defineDateGetter('getDay', 'getUTCDay');
    defineDateGetter('getMonth', 'getUTCMonth');
    defineDateGetter('getFullYear', 'getUTCFullYear');

    const spoofedGetYear = markAsNative(function getYear() {
        const shifted = spoofedLocalDate(this);
        if (!shifted) {
            return NaN;
        }
        return shifted.getUTCFullYear() - 1900;
    }, 'getYear');
    try {
        Object.defineProperty(OriginalDate.prototype, 'getYear', {
            value: spoofedGetYear, writable: true, configurable: true
        });
    } catch (e) {}

    function applySpoofedSetter(dateObj, utcSetterName, args) {
        const ms = dateObj.getTime();
        if (Number.isNaN(ms)) {
            return NaN;
        }
        const offset1 = calcOffsetMinutesCached(dateObj, config.tz);
        const shifted = new OriginalDate(ms - offset1 * 60000);
        const shiftedMs = shifted[utcSetterName].apply(shifted, args);
        let newMs = shiftedMs + offset1 * 60000;
        // 跨 DST 切换点时 offset 可能变了，再按新时间算一次
        const offset2 = calcOffsetMinutesCached(new OriginalDate(newMs), config.tz);
        if (offset2 !== offset1) {
            newMs = shiftedMs + offset2 * 60000;
        }
        dateObj.setTime(newMs);
        return newMs;
    }

    function defineDateSetter(name, utcSetterName, arityFn) {
        const fn = markAsNative(arityFn, name);
        try {
            Object.defineProperty(OriginalDate.prototype, name, {
                value: fn, writable: true, configurable: true
            });
        } catch (e) {}
    }

    defineDateSetter('setHours', 'setUTCHours', function setHours(hour, min, sec, ms) {
        return applySpoofedSetter(this, 'setUTCHours', arguments);
    });
    defineDateSetter('setMinutes', 'setUTCMinutes', function setMinutes(min, sec, ms) {
        return applySpoofedSetter(this, 'setUTCMinutes', arguments);
    });
    defineDateSetter('setSeconds', 'setUTCSeconds', function setSeconds(sec, ms) {
        return applySpoofedSetter(this, 'setUTCSeconds', arguments);
    });
    defineDateSetter('setMilliseconds', 'setUTCMilliseconds', function setMilliseconds(ms) {
        return applySpoofedSetter(this, 'setUTCMilliseconds', arguments);
    });
    defineDateSetter('setDate', 'setUTCDate', function setDate(date) {
        return applySpoofedSetter(this, 'setUTCDate', arguments);
    });
    defineDateSetter('setMonth', 'setUTCMonth', function setMonth(month, date) {
        return applySpoofedSetter(this, 'setUTCMonth', arguments);
    });
    defineDateSetter('setFullYear', 'setUTCFullYear', function setFullYear(year, month, date) {
        return applySpoofedSetter(this, 'setUTCFullYear', arguments);
    });
    const spoofedSetYear = markAsNative(function setYear(year) {
        const ms = this.getTime();
        if (Number.isNaN(ms)) {
            return NaN;
        }
        const fullYear = year >= 0 && year <= 99 ? 1900 + year : year;
        return applySpoofedSetter(this, 'setUTCFullYear', [fullYear]);
    }, 'setYear');
    try {
        Object.defineProperty(OriginalDate.prototype, 'setYear', {
            value: spoofedSetYear, writable: true, configurable: true
        });
    } catch (e) {}

    // toDateString 也按伪造时区来，否则和 getDate 对不上
    const spoofedDateToDateString = markAsNative(function toDateString() {
        if (Number.isNaN(this.getTime())) {
            return originalDateToString.call(this);
        }
        const p = spoofedDateParts(this);
        const m = p.map;
        return m.weekday + ' ' + m.month + ' ' + m.day + ' ' + m.year;
    }, 'toDateString');
    try {
        Object.defineProperty(OriginalDate.prototype, 'toDateString', {
            value: spoofedDateToDateString, writable: true, configurable: true
        });
    } catch (e) {}

    // 2b. 伪造 Date.prototype.toString / toTimeString / toLocale*，
    // 否则 offset 说是东京，toString 却显示真实时区，一眼对不上。
    // toUTCString / toISOString 是 UTC 本身，不改。
    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    function spoofedDateParts(dateObj) {
        const fmt = new OriginalDateTimeFormat('en-US', {
            timeZone: config.tz,
            weekday: 'short',
            year: 'numeric',
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
            hourCycle: 'h23',
            timeZoneName: 'long'
        });
        const parts = fmt.formatToParts(new OriginalDate(dateObj.getTime()));
        const map = {};
        for (const p of parts) {
            if (p.type !== 'literal') {
                map[p.type] = p.value;
            }
        }
        const offsetMin = calcOffsetMinutesCached(dateObj, config.tz);
        const gmtMin = -offsetMin;
        const sign = gmtMin >= 0 ? '+' : '-';
        const absMin = Math.abs(gmtMin);
        const gmt = 'GMT' + sign + pad2(Math.floor(absMin / 60)) + pad2(absMin % 60);
        return { map: map, gmt: gmt, tzName: map.timeZoneName || '' };
    }

    const spoofedDateToString = markAsNative(function toString() {
        if (Number.isNaN(this.getTime())) {
            return originalDateToString.call(this);
        }
        const p = spoofedDateParts(this);
        const m = p.map;
        return m.weekday + ' ' + m.month + ' ' + m.day + ' ' + m.year + ' ' +
            m.hour + ':' + m.minute + ':' + m.second + ' ' + p.gmt + ' (' + p.tzName + ')';
    }, 'toString');

    const spoofedDateToTimeString = markAsNative(function toTimeString() {
        if (Number.isNaN(this.getTime())) {
            return originalDateToTimeString.call(this);
        }
        const p = spoofedDateParts(this);
        const m = p.map;
        return m.hour + ':' + m.minute + ':' + m.second + ' ' + p.gmt + ' (' + p.tzName + ')';
    }, 'toTimeString');

    const spoofedDateToLocaleString = markAsNative(function toLocaleString() {
        const instance = new SpoofedDateTimeFormat(arguments[0], arguments[1]);
        return instance.format(this);
    }, 'toLocaleString');

    const spoofedDateToLocaleDateString = markAsNative(function toLocaleDateString() {
        const options = arguments[1] || { year: 'numeric', month: 'numeric', day: 'numeric' };
        const instance = new SpoofedDateTimeFormat(arguments[0], options);
        return instance.format(this);
    }, 'toLocaleDateString');

    const spoofedDateToLocaleTimeString = markAsNative(function toLocaleTimeString() {
        const options = arguments[1] || { hour: 'numeric', minute: 'numeric', second: 'numeric' };
        const instance = new SpoofedDateTimeFormat(arguments[0], options);
        return instance.format(this);
    }, 'toLocaleTimeString');

    try {
        Object.defineProperty(OriginalDate.prototype, 'toString', {
            value: spoofedDateToString, writable: true, configurable: true
        });
    } catch (e) {}
    try {
        Object.defineProperty(OriginalDate.prototype, 'toTimeString', {
            value: spoofedDateToTimeString, writable: true, configurable: true
        });
    } catch (e) {}
    try {
        Object.defineProperty(OriginalDate.prototype, 'toLocaleString', {
            value: spoofedDateToLocaleString, writable: true, configurable: true
        });
    } catch (e) {}
    try {
        Object.defineProperty(OriginalDate.prototype, 'toLocaleDateString', {
            value: spoofedDateToLocaleDateString, writable: true, configurable: true
        });
    } catch (e) {}
    try {
        Object.defineProperty(OriginalDate.prototype, 'toLocaleTimeString', {
            value: spoofedDateToLocaleTimeString, writable: true, configurable: true
        });
    } catch (e) {}

    // 3. 伪造 Intl.DateTimeFormat（未显式传 locale 时默认使用目标语言首项，未显式传 timeZone 时使用目标时区）
    function SpoofedDateTimeFormat() {
        if (!new.target) {
            return new SpoofedDateTimeFormat(arguments[0], arguments[1]);
        }
        const locales = arguments[0];
        const options = arguments[1];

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
    // supportedLocalesOf 原生 length 是 1，这里用 1 个形参保持一致
    SpoofedDateTimeFormat.supportedLocalesOf = markAsNative(function supportedLocalesOf(locales) {
        return OriginalDateTimeFormat.supportedLocalesOf.apply(OriginalDateTimeFormat, arguments);
    }, 'supportedLocalesOf');

    markAsNative(SpoofedDateTimeFormat, 'DateTimeFormat');
    defineFnName(SpoofedDateTimeFormat, 'DateTimeFormat');

    try {
        Object.defineProperty(Intl, 'DateTimeFormat', {
            value: SpoofedDateTimeFormat,
            writable: true,
            configurable: true
        });
    } catch (e) {}

    // 3b. 伪造其他 Intl 构造器的默认语言，否则
    // new Intl.NumberFormat().resolvedOptions().locale 还会漏真实语言。
    // 通用包装：未传 locales 时默认用目标语言列表；其余行为透传给原生构造器。
    function createSpoofedIntl(OriginalCtor, ctorName) {
        function SpoofedCtor() {
            if (!new.target) {
                return new SpoofedCtor(arguments[0], arguments[1]);
            }
            const locales = arguments[0] || frozenLanguages.slice();
            const options = arguments[1];
            return new OriginalCtor(locales, options);
        }
        SpoofedCtor.prototype = OriginalCtor.prototype;
        Object.defineProperty(SpoofedCtor.prototype, 'constructor', {
            value: SpoofedCtor, writable: true, configurable: true
        });
        if (typeof OriginalCtor.supportedLocalesOf === 'function') {
            SpoofedCtor.supportedLocalesOf = markAsNative(function supportedLocalesOf(locales) {
                return OriginalCtor.supportedLocalesOf.apply(OriginalCtor, arguments);
            }, 'supportedLocalesOf');
        }
        markAsNative(SpoofedCtor, ctorName);
        defineFnName(SpoofedCtor, ctorName);
        return SpoofedCtor;
    }

    ['NumberFormat', 'Collator', 'PluralRules', 'RelativeTimeFormat', 'ListFormat', 'DisplayNames', 'Segmenter'].forEach((ctorName) => {
        try {
            const OriginalCtor = Intl[ctorName];
            if (typeof OriginalCtor !== 'function') {
                return;
            }
            Object.defineProperty(Intl, ctorName, {
                value: createSpoofedIntl(OriginalCtor, ctorName),
                writable: true,
                configurable: true
            });
        } catch (e) {
            // 单个构造器失败不影响其他
        }
    });

    // 4. WebRTC 防泄露（JS 层，能覆盖大多数标准用法，但不是浏览器级）。
    // AdGuard 那种扩展是在浏览器层改 webRTCIPHandlingPolicy、直接拦 STUN，
    // 油猴只能在 JS 层拦截：强制 relay、只留 TURN 中继、过滤掉 host/srflx/prflx 候选。
    // 注意：这会弄坏需要点对点直连的视频通话（Meet / Zoom 等），菜单里可一键开关。
    // 已知局限：Worker / iframe 提前拿到原生引用的绕过、getStats 里的候选 IP、浏览器底层 UDP，
    // 这些 JS 层拦不住，想彻底还得靠扩展或浏览器设置。
    function shouldAllowIceCandidate(candidate) {
        if (!candidate) {
            return true; // null = 候选收集结束，放行
        }
        if (candidate.type && candidate.type !== 'relay') {
            return false;
        }
        const str = candidate.candidate || '';
        if (/typ\s+(host|srflx|prflx)/i.test(str)) {
            return false;
        }
        return true;
    }

    if (webrtcEnabled) {
        try {
            const OriginalRTCPeerConnection =
                window.RTCPeerConnection || window.webkitRTCPeerConnection || window.mozRTCPeerConnection;
            if (typeof OriginalRTCPeerConnection === 'function') {
                const originalAddEventListener = OriginalRTCPeerConnection.prototype.addEventListener;

                function SpoofedRTCPeerConnection() {
                    if (!new.target) {
                        return new SpoofedRTCPeerConnection(arguments[0]);
                    }
                    const userConfig = arguments[0] || {};
                    // 只保留 TURN/TURNS 中继，STUN 直接丢掉；没有中继就空数组，连接会失败但 IP 不漏
                    const keptServers = Array.isArray(userConfig.iceServers)
                        ? userConfig.iceServers.filter((s) => {
                            const urls = [].concat(s.urls || s.url || []);
                            return urls.some((u) => String(u).startsWith('turn:') || String(u).startsWith('turns:'));
                        })
                        : [];
                    const forcedConfig = Object.assign({}, userConfig, {
                        iceTransportPolicy: 'relay',
                        iceServers: keptServers
                    });
                    const pc = new OriginalRTCPeerConnection(forcedConfig);

                    let userHandler = null;
                    const filteringHandler = function (event) {
                        if (event && event.candidate && !shouldAllowIceCandidate(event.candidate)) {
                            return;
                        }
                        if (typeof userHandler === 'function') {
                            userHandler.call(pc, event);
                        }
                    };
                    try {
                        Object.defineProperty(pc, 'onicecandidate', {
                            get: function () { return userHandler ? filteringHandler : null; },
                            set: function (fn) { userHandler = fn; },
                            configurable: true,
                            enumerable: true
                        });
                    } catch (e) {}

                    try {
                        pc.addEventListener = markAsNative(function addEventListener(type, listener, options) {
                            if (type === 'icecandidate' && typeof listener === 'function') {
                                const wrapped = function (event) {
                                    if (event && event.candidate && !shouldAllowIceCandidate(event.candidate)) {
                                        return;
                                    }
                                    listener.call(this, event);
                                };
                                return originalAddEventListener.call(pc, type, wrapped, options);
                            }
                            return originalAddEventListener.apply(pc, arguments);
                        }, 'addEventListener');
                    } catch (e) {}

                    return pc;
                }

                SpoofedRTCPeerConnection.prototype = OriginalRTCPeerConnection.prototype;
                Object.defineProperty(SpoofedRTCPeerConnection.prototype, 'constructor', {
                    value: SpoofedRTCPeerConnection, writable: true, configurable: true
                });
                markAsNative(SpoofedRTCPeerConnection, 'RTCPeerConnection');
                defineFnName(SpoofedRTCPeerConnection, 'RTCPeerConnection');

                ['RTCPeerConnection', 'webkitRTCPeerConnection', 'mozRTCPeerConnection'].forEach((key) => {
                    try {
                        if (key in window) {
                            Object.defineProperty(window, key, {
                                value: SpoofedRTCPeerConnection, writable: true, configurable: true
                            });
                        }
                    } catch (e) {}
                });
            }
        } catch (e) {
            // WebRTC 伪装失败不影响时区伪装
        }
    }

    // 保存并刷新
    function applyConfig(nextTz, nextLanguages) {
        const trimmedTz = String(nextTz || '').trim();
        if (!isValidTimeZone(trimmedTz)) {
            alert(`无效的 IANA 时区名称：${trimmedTz}\n示例：Asia/Tokyo、America/New_York、Europe/London`);
            return;
        }
        const normalizedLangs = normalizeLanguages(nextLanguages, trimmedTz);
        GM_setValue(STORAGE_KEY, {
            tz: trimmedTz,
            languages: normalizedLangs
        });
        location.reload();
    }

    try {
        PRESETS.forEach((preset) => {
            const isCurrent = config.tz === preset.tz;
            const prefix = isCurrent ? '✅ ' : '';
            GM_registerMenuCommand(`${prefix}${preset.label}`, () => {
                applyConfig(preset.tz, preset.languages);
            });
        });

        GM_registerMenuCommand(`🛡️ WebRTC 防泄露：${webrtcEnabled ? '开' : '关'}（点我切换，关掉可恢复视频通话）`, () => {
            GM_setValue(WEBRTC_KEY, !webrtcEnabled);
            location.reload();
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
                '请输入语言列表（逗号分隔，留空则自动按“en + 本地语言”匹配）：',
                config.tz === trimmedTz ? config.languages.join(', ') : suggestedLangs
            );
            if (inputLangs === null) return;

            applyConfig(trimmedTz, inputLangs);
        });
    } catch (e) {
        // 菜单注册失败不影响时区伪装本身
    }
})();
