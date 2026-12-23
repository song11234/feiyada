# 管理后台独立项目

此目录包含可独立安装依赖、启动和构建的管理后台前端。用户数据仍由 `D:\FeiYaDa` 中现有 API 服务和数据库提供；不要在此目录创建第二份数据库。

## 启动

在 `D:\FeiYaDa` 启动共用 API 后，在本目录运行：

```powershell
npm install
npm run dev
```

开发地址为 `http://127.0.0.1:5174/admin/overview`。本地 Vite 将 `/api` 和 `/assets` 代理到 `http://127.0.0.1:5173`。

## 构建和部署

```powershell
npm run build
npm run preview
```

部署 `dist` 静态文件，并将 `/api` 请求反向代理到共用服务。生产构建如需把 API 域名写入前端 bundle，在构建前设置 `VITE_API_ORIGIN`（见 `.env.production.example`）；同域反向代理可避免跨域配置。
