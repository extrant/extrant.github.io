# Posegraph 教程网站

教程内容在 `src/content/docs`（中文）和 `src/content/docs/en`（英文），两边文件名一一对应；章节顺序在 `astro.config.mjs` 的 `sidebar`。

```
npm install
npm run build      # 结果写到 ../posegraph/guide，提交并推送 main 就上线
```

- 版本锁定在 `package.json`；本机 Node 太旧，所以构建用 `node_modules/node` 里的那份。
- 动画在 `public/clips/<zh|en>`，由 Posegraph 仓库的 `tools/UiPreview`（`clip-*` 场景，见 `ClipScenes.cs`）离线生成，页面里用 `<Clip>` 引用。
- 截图在 `src/assets`，构建时自动压成 WebP。

## 每一页怎么写

`description` 会显示成标题下的导语：一两句说清能得到什么、什么时候看。正文按这个顺序：步骤（一步一个动作，先说在哪再说点什么）→ 需要时再查的参数（用表格）→ 容易踩的坑 → 下一步。标题写「读者想做什么、看到了什么」，不写功能分类。

## 操练台

`src/playground`：`pose.js`（骨骼和拖点）、`lights.js`（灯光方案）、`stage.js`（木偶和画面）、`app.js`（三个练习和步骤）。页面里用 `<Playground station="joint|edit|light" />`，不写 `station` 就三个都有。点了「开始练习」才下载 three.js（压缩后约 150KB）。

`rig.json` 是人族中原男的骨骼和一张示例照片的识别结果。插件里控制点颜色、按键或灯光方案改了，这里要跟着改。封面在 `public/practice`。
