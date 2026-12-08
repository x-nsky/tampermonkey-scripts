# 修改浏览器时区与语言（隐蔽增强版）

按目标时区自动匹配“本地语言 + en”，并伪造时区与 `navigator` 语言接口。

- 版本：1.3
- 适用：所有网站（`*://*/*`）
- 运行：`document-start`

## 安装

点击安装：[spoof-timezone-language.user.js](./spoof-timezone-language.user.js)

或直接打开 raw 链接安装：

https://raw.githubusercontent.com/x-nsky/tampermonkey-scripts/main/scripts/spoof-timezone-language/spoof-timezone-language.user.js

## 功能

- 伪造 `navigator.language` / `navigator.languages`
- 按目标时区动态计算 `Date.prototype.getTimezoneOffset`
- 伪造 `Intl.DateTimeFormat`，未显式传 `timeZone` 时默认使用目标时区
- 伪装被改写的函数为 native code（`Function.prototype.toString`）
- 油猴菜单切换预设时区，或自定义 IANA 时区与语言

## 预设

- 东京 `Asia/Tokyo` · ja + en（默认）
- 上海 `Asia/Shanghai` · zh-CN + en
- 伦敦 `Europe/London` · en-GB + en
- 纽约 `America/New_York` · en-US + en
- 洛杉矶 `America/Los_Angeles` · en-US + en

自定义时区时，会按时区自动推断目标地区语言 + en，例如首尔 ko、巴黎 fr、柏林 de、马德里 es 等。

## 注意

- 修改配置后会自动刷新页面生效。
- 配置保存在 Tampermonkey 的 `GM_getValue('tz_lang_config_v13')` 中。
