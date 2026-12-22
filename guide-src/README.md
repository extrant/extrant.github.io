# Posegraph 教程网站

教程内容在 `src/content/docs`（中文）和 `src/content/docs/en`（英文），两边文件名一一对应；章节顺序在 `astro.config.mjs` 的 `sidebar`。

```
npm install
npm run build      # 结果写到 ../posegraph/guide，提交并推送 main 就上线
```

- 版本锁定在 `package.json`；本机 Node 太旧，所以构建用 `node_modules/node` 里的那份。
- 动画在 `public/clips/<zh|en>`，由 Posegraph 仓库的 `tools/UiPreview`（`clip-*` 场景，见 `ClipScenes.cs`）离线生成，页面里用 `<Clip>` 引用。
- 截图在 `src/assets`，构建时自动压成 WebP。
