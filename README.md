# 京东云 AX1800 PRO（RE-SS-01）

这是 [JDCloud-AX1800-Pro-RE-SS-01](https://github.com/xiaofu2415/JDCloud-AX1800-Pro-RE-SS-01) 的专用 LibWrt 云编译仓库，只构建机身型号为 `RE-SS-01` 的京东云 AX1800 PRO 固件。上游固定为 `LiBwrt/LibWrt` 的 `25.12-nss` 分支，目标设备固定为 `jdcloud_re-ss-01`。

> 本项目不是京东云、LibWrt 或 iStoreOS 的官方固件。刷机有造成设备无法启动和数据丢失的风险，请先备份设备特有分区并准备可用的恢复路径。

## 固件选择

| 变体 | 产品版本 | 状态 | 登录后的页面 | 发布策略 |
| --- | --- | --- | --- | --- |
| Argon | `1.0.0` | 稳定版 | 标准 LuCI 页面使用 Argon | 正式发布，可设为 GitHub Latest |
| iStoreOS Dashboard | `0.1.0-rc.6` | 稳定候选版 | QuickStart 首页；其他 LuCI 页面使用 Argon | Prerelease，验收通过后再转正式版 |

Argon 仍是稳定推荐，直到 iStore beta/RC 完成真机硬件验证；`0.1.0-rc.6` 完成验收后才能替代当前 Argon 稳定版。

iStore 可以显示软件列表，但其中单个应用不保证兼容 LibWrt 25.12 或 RE-SS-01。构建成功也不等于真机兼容；beta 必须完成物理设备验收后才能合并到 `main`。

## 手动云编译

1. 打开本仓库的 **Actions** 页面并选择 **Build JDCloud RE-SS-01**。
2. 点击 **Run workflow**，在 `variant` 中选择 `argon` 或 `istore`。
3. 等待测试、编译和产物校验完成。
4. 从该次运行的 Artifact 或 [Releases](https://github.com/xiaofu2415/JDCloud-AX1800-Pro-RE-SS-01/releases) 下载与所选变体、版本和用途完全一致的文件。
5. 刷写前根据 `SHA256SUMS` 校验 SHA-256，并确认应该使用 factory 还是 sysupgrade 镜像。

工作流无需个人访问令牌或额外仓库 Secret。它只在 GitHub Actions 中编译和发布文件，不会自动刷写路由器，也不会上传路由器数据。

## 默认服务边界

两个变体都预装 PassWall2、MosDNS、AdGuard Home、nlbwmon、Tailscale、SQM、Argon、Bootstrap 和简体中文。PassWall2 的全局主开关、MosDNS、AdGuard Home、Tailscale 与 SQM 首次启动保持关闭；PassWall2 的 init 服务保持启用，因此用户在 LuCI 打开主开关并保存后可直接启动，不会再遇到“主开关已开但启动项仍禁用”。nlbwmon 默认启用，数据每 5 分钟提交一次并保留 3 期数据库。Docker/Dockerman 不纳入下一版基线，以减少固件体积、依赖和误启用风险。PassWall2 的首次启动策略会把内置 `DirectFront`、`DirectGame` 分流规则固定到“直连”；默认不会接管流量。

iStore 变体另外包含 QuickStart、iStore、NetAudit 网络审计（本地模式 `netifyd`）、Tailscale 管理页、FastNet 和 LuCI Web 终端；`Samba4 / wsdd2` 与 `Docker/Dockerman` 已从 iStore 基线中移除（保留 `block-mount` 支撑 `/mnt/storage` 与 swap）。QuickStart 是落地首页，不是完整主题；标准 LuCI 页面仍由 Argon 渲染，Bootstrap 作为恢复主题。QuickStart 的自动改网服务和 WAN 事件钩子已禁用，并移除侧边栏冗余入口（`NetworkGuide`、`RAID`、`S.M.A.R.T.`，同步隐藏空置的 `NAS` 栏）及在线 OTA 更新提醒、默认隐藏未安装的空白占位卡片，同时在首页新增实时 **NetAudit（代理/直连实时与今日流量、IPv6 分流状态）** 与 **PassWall2 / Tailscale 运行状态卡片**；LAN、WAN、DHCP 与无线设置仍应只通过标准 LuCI 管理。内置 `luci-app-netaudit` 仅监听 `br-lan` 本地流且关闭云端上报，具备设备↔路由器↔去向三列实时拓扑、~45 个离线品牌 SVG 矢量 Logo 与彩色字母徽标、流式 `geosite.dat`（1,400+ 品牌）自动分类、设备与去向双向复合筛选、PassWall2/Xray 与 conntrack 双信号路由标注及「IPv4 代理 / IPv6 绕过」检测。PassWall2、MosDNS、AdGuard Home、Tailscale、FastNet 和 SQM 默认关闭。固件按已核验的 RE-SS-01 分区 UUID 持久化 `/mnt/storage` 与低优先级 swap；没有匹配 UUID 或文件系统时不会格式化、覆盖或自动接管分区。固件不添加默认凭据，也不为 ttyd 新增 WAN 防火墙开放规则。首次登录后必须设置安全的 root 密码。

iStore 版全新安装时，Tailscale 开机自启默认关闭；使用本项目支持的 LibWrt 保留配置升级时，沿用升级前的自启选择。

## 使用指南

- [RC5 双栈修复与验收边界](docs/DUALSTACK-RC5.md)：Tailscale 标记合并、TPROXY LAN 回程、旧补丁迁移与 ttyd 正确路径。

- [变体说明](docs/VARIANTS.md)：组件、首页、默认服务、资源与成熟度差异。
- [构建指南](docs/BUILD.md)：手动选择变体、更新版本和处理失败。
- [刷写指南](docs/FLASHING.md)：factory/sysupgrade 区别、SHA-256 校验和恢复基线。
- [发布指南](docs/RELEASES.md)：版本、标签、文件名和 Latest/Prerelease 规则。
- [存储策略](docs/STORAGE.md)：storage 分区与 swap 的核验与回滚边界。
- [安全指南](SECURITY.md)：密码、管理界面、ttyd 和 WAN 暴露边界。

用户可见变更记录见 [CHANGELOG.md](CHANGELOG.md)。本地仓库检查使用：

```bash
bash tests/test-builder.sh
```
