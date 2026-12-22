import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

const g = (zh, en, items) => ({ label: zh, translations: { en }, items });
const beta = { text: { 'zh-CN': '测试', en: 'Beta' }, variant: 'note' };
const lab = { text: { 'zh-CN': '实验', en: 'Experimental' }, variant: 'caution' };

export default defineConfig({
  site: 'https://extrant.github.io',
  base: '/posegraph/guide',
  outDir: '../posegraph/guide',          // 构建结果直接放进网站，推 main 就上线
  trailingSlash: 'always',
  integrations: [starlight({
    title: { 'zh-CN': 'Posegraph 教程', en: 'Posegraph guide' },
    defaultLocale: 'root',
    locales: { root: { label: '简体中文', lang: 'zh-CN' }, en: { label: 'English', lang: 'en' } },
    customCss: ['./src/styles/guide.css'],
    components: { SocialIcons: './src/components/HeaderLinks.astro', PageTitle: './src/components/PageTitle.astro' },
    lastUpdated: false,
    tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
    // 由浅入深：前一组学会了再看后一组
    sidebar: [
      g('第一次用', 'Get started', ['install', 'backend', 'first-pose', 'main-window', 'playground']),
      g('把姿势调准', 'Get the pose right', ['hints', 'tuning', 'joints', 'extra-views']),
      g('拍出来', 'Take the shot', ['camera', 'lighting', 'composition']),
      g('存起来', 'Keep your work', ['library', 'export', 'brio-edits']),
      g('多个人', 'Several people', ['one-image-each', 'group-photo']),
      g('更进一步', 'Go further', [
        { slug: 'expression', badge: beta }, 'editor', 'editor-axes', { slug: 'hand-snapping', badge: lab }, 'lighting-details', { slug: 'gobos', badge: lab }]),
      g('动起来', 'Motion', [{ slug: 'video', badge: beta }, { slug: 'video-fixes', badge: beta }, 'idle']),
      g('帮助', 'Help', ['faq', 'update', 'community']),
    ],
  })],
});
