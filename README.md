# 菲亚达门窗共用 API 服务

根目录只保留小程序与管理后台共用的 API、数据库和运维文件。前端项目分别位于 `kehudaun` 与 `houtaiduan`。

## 启动共用服务

在 `D:\FeiYaDa` 运行：

```powershell
npm install
npm start
```

默认 API 地址为 `http://127.0.0.1:5173`。首次启动会在 `storage/data` 初始化 SQLite 数据；订单附件和上传文件保存在 `storage/uploads`。这两个目录是业务数据，不能作为构建产物清理。

双击 `启动管理后台.cmd` 会启动共用 API 和 `houtaiduan` 的开发服务，后台地址为 `http://127.0.0.1:5174/admin/overview`。双击 `启动客户端.cmd` 会打开 `kehudaun`，再由微信开发者工具导入项目。

## 前端目录

- `kehudaun`：微信小程序，配置 `config.js` 中的 API 地址后用微信开发者工具打开。
- `houtaiduan`：独立管理后台前端。进入目录后运行 `npm install`、`npm run dev` 或 `npm run build`。
- `server`、`shared`：小程序和后台共用的 API 服务及共享逻辑。

前后端分目录但共用一套后端数据。线上后台和小程序应配置同一个 API 服务地址。

## 运维和备份

- `storage/data`：SQLite 数据与本地服务日志。
- `storage/uploads`：客户、订单、工序及售后附件。
- `storage/backups`：线上备份的本机副本。
- `deploy`、`scripts/deploy`、`docs/operations`：线上部署、备份和恢复资料。
- `.deployment`：部署验证资料及敏感凭据，限制访问，不要公开或随意清理。

`npm run build` 检查 API 入口语法；`npm run check:native` 检查微信小程序文件；管理后台在自己的目录独立构建。
