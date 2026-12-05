# The Memory Tree · 圣诞树

[打开 GitHub Pages](https://didiaodelaoying1.github.io/DIDIAODELAOYING-CHRITSMAS-TREE/)

用 React、TypeScript 和 Vite 构建的 3D 圣诞树。Three.js 和 React Three Fiber 渲染场景，drei 提供面向摄像机的光效平面，GSAP 驱动开场、解构与播放。照片和元数据保存在当前浏览器的 IndexedDB 中。手机和电脑使用相同的粒子、抗锯齿和辉光设置。

## 本地运行

```sh
npm ci
npm run dev
```

用支持 WebGL 2 的浏览器打开终端显示的地址。运行 `npm run check` 检查类型，运行 `npm run build` 生成 `dist/`，运行 `npm run preview` 预览生产构建。

## 操作

- 首次打开可选圣诞主题和收礼人，然后开启圣诞奇迹。「重播开场」会返回播放按钮。右上角眼睛按钮可显示或隐藏工具栏、底部操作区和缩放按钮。
- 成树后可展开界面并打开 **切换主题**，调整配色与收礼人，或返回开场。留空时显示 **TO · YOU**。
- 展开界面后，点击眼睛下方的 **进入全屏**。切换后工具栏会收起，点击同一个按钮退出。浏览器不支持原生全屏时进入网页内沉浸模式。
- **添加回忆** 支持多选 JPG、PNG 和 WebP。相册中可管理照片。没有个人照片时展示四张示例图。
- 树体与照片会缓慢旋转。相框贴合照片的原始比例。单击照片会在场景中放大，点击页面任意位置或按 Esc 可归位。用 **播放回忆** 依次放大照片。
- 双击或双点树体和场景中央以散开或汇聚。按住 350 毫秒后拖动可环绕和俯仰。
- 滚轮、双指捏合或放大和缩小按钮可调整场景距离。
- 页面失焦时暂停动画。系统开启减少动态效果时使用简短开场。

## 示例照片

- [雪中的小屋 · Maximus Mazar](https://unsplash.com/photos/IED7T01FDDI)
- [暖暖的热可可 · An Shved](https://unsplash.com/photos/6kCphMneD5Y)
- [十二月的灯火 · Sára Sedlmajerová](https://unsplash.com/photos/WceeP-5EfwI)
- [寂静的树林 · Alexandra](https://unsplash.com/photos/JmSccJ_Kw60)

网页字体使用 Cormorant Garamond、Manrope 和 Pinyon Script。
