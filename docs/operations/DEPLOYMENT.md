# 菲亚达线上部署

已部署到现有阿里云 ECS（112.124.6.232），使用 SQLite 和独立持久目录。首次部署日期：2026-12-04（北京时间）。

## 访问与账号

- 客户网站：https://feiyada.112.124.6.232.sslip.io/app
- 管理后台：https://feiyada.112.124.6.232.sslip.io/admin/overview
- 健康检查：https://feiyada.112.124.6.232.sslip.io/api/health
- 本机线上账号文件：`D:\FeiYaDa\.deployment\线上账号.txt`。线上管理员、车间、客服均使用独立随机密码，本地演示密码没有修改。

当前使用 sslip.io 提供的临时域名，独立 HTTPS 证书已签发并配置续期。它依赖第三方 DNS 和当前服务器 IP；正式长期使用应换为企业自有域名，再从线上后台下载客户码。更换域名后需重新分发二维码；客户归属和订单数据仍可保留。

443 端口原来已经用于另一套网站，因此菲亚达通过独立域名虚拟主机接入，原 IP 入口继续指向原站点。曾验证 8443 公网连接超时，最终方案不依赖该端口。未更改其他项目的数据库、程序、端口或 Nginx 虚拟主机。

## 程序与业务数据

| 内容 | 服务器位置 |
| --- | --- |
| 程序版本 | `/opt/feiyada/releases/20261204-02` |
| 当前版本链接 | `/opt/feiyada/current` |
| 独立 Node.js 24 与 FFmpeg | `/opt/feiyada/runtime/bin` |
| 数据库 | `/var/lib/feiyada/data/platform.sqlite` |
| 上传的图片与视频 | `/var/lib/feiyada/uploads` |
| 环境配置 | `/etc/feiyada.env` |
| 数据及附件备份 | `/var/backups/feiyada` |
| 服务 | `feiyada.service`，监听 `127.0.0.1:5188` |
| HTTPS 配置 | `/etc/nginx/conf.d/feiyada.conf` |
| HTTP 跳转及证书验证 | `/etc/nginx/conf.d/feiyada-domain-http.conf` |

首次导入使用 Node SQLite 在线备份接口生成一致的本地数据库快照，包含 WAL 中已提交的数据；没有直接复制运行中的主数据库文件。本机 SQLite 及上传文件保持原状。导入保留原业务记录，并把 Windows 附件路径转换为服务器上的 Linux 路径。每条可独立删除的附件记录使用独立文件，避免删除工序附件误删首页视频。

导入副本中工作人员密码已轮换，旧工作人员登录会话已清空。首次导入所需的迁移包和密码均在本机 `.deployment` 目录，已加入 Git 忽略并收紧目录权限，不能放入公开下载目录。

本地开发与线上数据相互独立。以后发布只更新程序，不能重新导入本地演示数据库覆盖线上数据。

## 每日备份与本机副本

- 服务器：`feiyada-backup.timer` 每天北京时间 03:45 触发，附加最多 5 分钟随机延迟，保留最近 7 份。
- 备份期间短暂停止菲亚达服务，保证数据库与附件来自同一静止状态，完成或失败后恢复服务；其他网站不受影响。
- 每份包含 `platform.sqlite`、`uploads.tar.gz`、`manifest.json`。成功检查 SQLite 完整性及外键后才形成正式备份目录。
- 本机 Windows 计划任务 `FeiYaDa-Download-Backups`：每天 04:15 和当前用户登录时下载最新完成的备份，目标为 `D:\FeiYaDa\storage\backups\online`。电脑需要开机、联网，且当前用户已登录；电脑离线时不会产生新的本机副本。默认不自动删除本机已下载备份。
- 本机副本通过 SSH/SCP 下载，严格校验服务器主机密钥。私钥位于 `.deployment\ssh`，仅当前用户可读取。
- 未配置阿里云 OSS 等全天候自动异地存储；当前第二份副本在用户电脑。需要电脑关机期间仍自动异地备份时，应接入 OSS 或另一台始终在线的备份主机。

手动备份与检查：

```bash
systemctl start feiyada-backup.service
journalctl -u feiyada-backup.service -n 20 --no-pager
systemctl status feiyada.service --no-pager
systemctl list-timers --all | grep feiyada
```

本机手动下载：

```powershell
powershell.exe -NoProfile -File D:\FeiYaDa\scripts\deploy\pull-backups.ps1
```

## 更新程序

1. 在本机完成构建和必要测试，打包 `server`、`shared`、`scripts/deploy`、`deploy`、`package.json`、`package-lock.json`。
2. 在服务器 `/opt/feiyada/releases/<新版本>` 解压，复核新版本配置中的正式域名、证书路径和端口。
3. 在新版本目录运行 `bash deploy/install.sh`。脚本先备份已有数据、安装生产依赖，再切换版本、启动检查并验证 Nginx 配置。数据和上传目录不在版本包内。
4. 通过公网验证小程序 API、后台登录、客户码和视频读取。发布中途失败时先看日志并回退程序版本；若新版改了数据库结构，需单独评估数据兼容性或恢复发布前备份。

安装脚本要求数据文件已准备好；不会在意外丢失线上数据库时自动创建空库。全新环境可先用独立强密码初始化正式空库，再启用服务。

```bash
systemctl status feiyada --no-pager
journalctl -u feiyada -n 60 --no-pager
nginx -t
```

## 恢复

先将备份目录下载到安全位置，保留当前库和附件，再停止服务，把备份中的 `platform.sqlite` 恢复到 `/var/lib/feiyada/data`，把 `uploads.tar.gz` 解压到 `/var/lib/feiyada/uploads`，恢复 `feiyada:feiyada` 所有权后启动服务。不要把备份中的数据库与另一份日期的附件混合。原目录恢复位置相同时，数据库中的附件绝对路径无需修改。

恢复前必须保留当前数据和环境配置。初次部署已实际用独立临时目录恢复一份备份，启动独立后端并验证订单、八道工序、全部附件、视频上传转码和 Range 播放。没有以测试数据覆盖正式数据库。

## 已验证与待办

- 本地生产构建通过，现有 70 项测试全部通过。
- 公网 HTTPS、客户和后台页面、三种工作人员登录、旧演示密码拒绝、Secure/HttpOnly Cookie 通过。
- 客户码生成使用线上 HTTPS 地址；历史工序视频支持 Range 分段读取。
- 实际生成服务器备份并下载到本机，完成独立恢复及视频上传验证。
- 已配置开机启动、异常重启、每日备份及证书续期定时任务。
- 后端仅在显式设置 `TRUST_PROXY=loopback` 时信任本机 Nginx 的转发头；Nginx 覆盖客户端 IP 头，登录限流按实际访问者区分。
- 微信企业配置仍为空，不宣称已经接通微信小程序登录或原生小程序码。
- 截图显示 ECS 到期时间为 **2026-12-05 23:59:59**。本次没有办理付费续费，请在到期前处理。
- 当前服务器已有多套应用，配置为 2 核 2GB；菲亚达设置独立资源上限。长期承载和大视频转码仍需结合真实业务监测，必要时升级内存、引入对象存储。
