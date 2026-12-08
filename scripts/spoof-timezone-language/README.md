# 隐私检测防护

伪装浏览器时区、语言与 WebRTC，防止隐私检测泄露。按目标时区自动匹配“en + 本地语言”，默认英语优先。

- 版本：1.4.3
- 适用：所有网站（`*://*/*`）
- 运行：`document-start`

## 安装

点击安装：[spoof-timezone-language.user.js](./spoof-timezone-language.user.js)

或直接打开 raw 链接安装：

https://raw.githubusercontent.com/x-nsky/tampermonkey-scripts/main/scripts/spoof-timezone-language/spoof-timezone-language.user.js

## 功能

- 伪造 `navigator.language` / `navigator.languages`（英语置顶）
- 按目标时区动态计算 `Date.prototype.getTimezoneOffset`（按小时缓存）
- 伪造 `Date` 取值 / 设置方法：`getHours/getMinutes/getSeconds/getDate/getDay/getMonth/getFullYear/getYear` 及对应的 `set*`，以及 `toString` / `toDateString` / `toTimeString` / `toLocale*`，与 offset 保持一致
- 伪造 `Intl.DateTimeFormat`，未显式传 `timeZone` 时默认使用目标时区；同时伪造 `NumberFormat` / `Collator` / `PluralRules` / `RelativeTimeFormat` / `ListFormat` / `DisplayNames` / `Segmenter` 的默认语言
- WebRTC 防泄露（默认开，JS 层）：强制 `iceTransportPolicy: 'relay'`，只保留 TURN/TURNS 中继，过滤掉 `host` / `srflx` / `prflx` 候选；菜单可一键开关
- 伪装被改写的函数为 native code，并修正 `Intl.DateTimeFormat.name` / `length` / `supportedLocalesOf.length` 等可检测项
- 油猴菜单切换预设时区，或自定义 IANA 时区与语言

## 预设

- 东京 `Asia/Tokyo` · en + ja（默认）
- 首尔 `Asia/Seoul` · en + ko
- 上海 `Asia/Shanghai` · en + zh-CN
- 伦敦 `Europe/London` · en-GB + en
- 纽约 `America/New_York` · en-US + en
- 洛杉矶 `America/Los_Angeles` · en-US + en

自定义时区时，会按时区自动推断“en + 本地语言”，例如首尔 ko、巴黎 fr、柏林 de、马德里 es 等。自定义输入语言时也会强制英语置顶。

## 变更记录

- 1.4.3：改名“隐私检测防护”，更贴合主题（时区 / 语言 / WebRTC，不只是时区语言）。文件名与路径不变，仍是 `spoof-timezone-language.user.js`，自动更新链接不变；但 Tampermonkey 按名字+命名空间认脚本，改名后旧名脚本可能仍在，需手动删掉旧的“修改浏览器时区与语言（英语优先版）”，避免两个同时跑。
- 1.4.2：补齐 `Date` 取值/设置方法（`getHours` 等不再漏真实时区）；新增 WebRTC 防泄露（JS 层，强制 relay、只留 TURN、过滤 host/srflx/prflx，菜单可开关）。
- 1.4.1：英语强制置顶（自定义输入也不例外）；补齐 `Date.toString` 等时区泄露点；补齐其他 `Intl.*` 构造器的语言泄露点；修正 `name` / `length` 泄露点；`getTimezoneOffset` 按小时缓存；预设由同一份时区规则派生并新增首尔；各处 `defineProperty` 失败不再阻断菜单；清理 v13 旧存储键。`@namespace` 保持 `http://tampermonkey.net/` 不变，避免已安装的 v1.3 / v1.4 无法识别为同一脚本而断更。
- 1.4：英语优先版，存储键换为 `tz_lang_config_v14`，避免旧 ja 优先配置覆盖。
- 1.3：本地语言优先版。

## 注意

- 修改配置后会自动刷新页面生效。
- 配置保存在 Tampermonkey 的 `GM_getValue('tz_lang_config_v14')` 中；WebRTC 开关保存在 `spoof_webrtc_enabled_v142` 中。
- WebRTC 防泄露开着时，需要点对点直连的视频通话（Meet / Zoom 等）会受影响，菜单里关掉即可恢复。
- **已知限制：`Accept-Language` 请求头改不了。** 油猴脚本只能改 JS 里的语言，浏览器发请求时带的还是真实语言，服务端对比就能发现不一致。想彻底改，得改浏览器语言设置或用代理。
- **WebRTC 也是 JS 层拦截，不是浏览器级。** Worker / iframe 提前拿到原生引用的绕过、`getStats` 里的候选 IP、浏览器底层 UDP，这些拦不住。AdGuard 那种扩展是在浏览器层改策略、直接拦 STUN，效果更彻底。
