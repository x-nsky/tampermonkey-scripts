# 修改浏览器时区与语言（英语优先版）

按目标时区自动匹配“en + 本地语言”，并伪造时区与 `navigator` 语言接口。

- 版本：1.4.1
- 适用：所有网站（`*://*/*`）
- 运行：`document-start`

## 安装

点击安装：[spoof-timezone-language.user.js](./spoof-timezone-language.user.js)

或直接打开 raw 链接安装：

https://raw.githubusercontent.com/x-nsky/tampermonkey-scripts/main/scripts/spoof-timezone-language/spoof-timezone-language.user.js

## 功能

- 伪造 `navigator.language` / `navigator.languages`（英语置顶）
- 按目标时区动态计算 `Date.prototype.getTimezoneOffset`（按小时缓存）
- 伪造 `Date.prototype.toString` / `toTimeString` / `toLocaleString` / `toLocaleDateString` / `toLocaleTimeString`，与 offset 保持一致
- 伪造 `Intl.DateTimeFormat`，未显式传 `timeZone` 时默认使用目标时区；同时伪造 `NumberFormat` / `Collator` / `PluralRules` / `RelativeTimeFormat` / `ListFormat` / `DisplayNames` / `Segmenter` 的默认语言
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

- 1.4.1：英语强制置顶（自定义输入也不例外）；补齐 `Date.toString` 等时区泄露点；补齐其他 `Intl.*` 构造器的语言泄露点；修正 `name` / `length` 泄露点；`getTimezoneOffset` 按小时缓存；预设由同一份时区规则派生并新增首尔；各处 `defineProperty` 失败不再阻断菜单；清理 v13 旧存储键。`@namespace` 保持 `http://tampermonkey.net/` 不变，避免已安装的 v1.3 / v1.4 无法识别为同一脚本而断更。
- 1.4：英语优先版，存储键换为 `tz_lang_config_v14`，避免旧 ja 优先配置覆盖。
- 1.3：本地语言优先版。

## 注意

- 修改配置后会自动刷新页面生效。
- 配置保存在 Tampermonkey 的 `GM_getValue('tz_lang_config_v14')` 中。
- **已知限制：`Accept-Language` 请求头改不了。** 油猴脚本只能改 JS 里的语言，浏览器发请求时带的还是真实语言，服务端对比就能发现不一致。想彻底改，得改浏览器语言设置或用代理。
