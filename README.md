# tampermonkey-scripts

Tampermonkey userscripts collection.

## 脚本列表

| 脚本 | 功能 | 安装 |
| --- | --- | --- |
| 修改浏览器时区与语言（英语优先版） v1.4.2 | 按目标时区自动匹配“en + 本地语言”，伪造时区与 navigator 语言接口，含 Date 取值与 WebRTC 防泄露 | [安装](https://raw.githubusercontent.com/x-nsky/tampermonkey-scripts/main/scripts/spoof-timezone-language/spoof-timezone-language.user.js) |

## 目录结构

```
scripts/
  <script-name>/
    <script-name>.user.js
    README.md
```

每个脚本一个文件夹，`.user.js` 与说明放在一起。

## 更新

每个脚本头部都写了 `@updateURL` / `@downloadURL`，指向本仓库的 raw 链接，Tampermonkey 会自动检测更新。改脚本时记得同步 bump `@version`。
