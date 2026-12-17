# 一键立绘生成器 · Sprite Studio MVP

面向 B 站手书、AI 漫剧、独立游戏与二创作者的 **角色一致性 2K 原生透明立绘工作台**。

> 「AI 产品经理 7 天实战冲刺」实战项目 — 从竞品实测、并行双分支工作流设计、VibeCoding 上线、统计级 Bad Case 评测到真人盲测与 AI PRD 的完整闭环作品。

## 核心亮点

1. **并行双分支解耦工作流（防串衣污染）**：
   - **Step 1A（VLM 画风反推器）**：从画风参考图提取纯视觉画风与避坑约束，严禁混入参考图服装与外围白光晕；
   - **Step 1B（VLM 角色锚点与附加物识别）**：提取静态物理外貌/服饰锚点，并将原图手持道具与伴生小精灵识别为**可勾选留/去标签**；
   - **Step 2（Prompt Rewriting 动作扩写）**：将手书歌词或简短情绪词安全转译为单人可画肢体动作与表情（零背景、零换衣）；
   - **Step 3（Seedream 5.5 2K 原生透明 PNG 直出）**：支持「精选画风 / 双图强迁移 / 同画风表情差分」三模式，直出 `1664×2496` 无水印真 RGBA 透明 PNG。
2. **创作者友好质检与本地零运维工作台**：
   - 前端 0 算力单人裁剪框（解决双人合影）
   - 棋盘格 / 纯黑底查毛边 / 纯白底 / 上传背景图拖拽试站位 + 500% 全屏滚轮放大看细节
   - File System Access API 指定路径另存为 & 绑定默认目录一键静默保存
   - 纯浏览器 IndexedDB 持久化资产库（成品立绘 / 角色卡 / 画风配方）

## 本地启动（零外部依赖，Node.js >= 18）

1. 在项目根目录创建 `.env`：
```env
ARK_API_KEY=你的火山方舟APIKey
VLM_MODEL_ID=doubao-seed-evolving
SEEDREAM_MODEL_ID=doubao-seedream-5-5-261028
APP_INVITE_CODE=tan2026
```
2. 启动服务：
```bash
node server.js
```
浏览器打开 `http://localhost:3000` 即可使用。
