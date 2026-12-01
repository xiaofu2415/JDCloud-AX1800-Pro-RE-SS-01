# 变更记录

本文件按产品版本记录用户可见变化。Argon 与 iStoreOS Dashboard 使用独立版本线。

## 0.1.0-rc.6

- 固件版本信息展示：LuCI 状态页「固件版本」自动追加当前产品版本号（如 `RE-SS-01 istore v0.1.0-rc.6`），便于刷机后快速核对。
- 新增内置 `luci-app-netaudit`（0.3.0，网络审计）与本地模式 `netifyd`（仅监听 `br-lan`，关闭云端上报）：提供实时设备↔路由器↔去向三列拓扑、~45 个离线品牌 SVG 矢量 Logo 与彩色字母徽标、流式 `geosite.dat`（1,400+ 品牌）自动分类与自定义域名覆盖、设备与去向双向复合筛选、PassWall2/Xray 日志与 conntrack 双信号代理/直连精准分流标注，以及 IPv6 分流识别与「IPv4 代理 / IPv6 绕过」泄露检测。
- 移除 `luci-app-samba4`、`samba4-server` 与 `wsdd2` 以降低固件体积与常驻开销；保留 `block-mount` 支撑 `/mnt/storage` 与 swap 挂载。
- QuickStart 首页与菜单精简优化：构建阶段按 SHA-256 校验移除 `NetworkGuide`、`RAID`、`S.M.A.R.T.` 入口（使空置的 `NAS` 侧边栏彻底隐藏）；关闭 iStoreOS 在线 OTA 检查横幅；默认隐藏「网络向导」快捷卡片与未安装的空白占位模块；在 QuickStart 首页新增实时 **网络审计（代理/直连流量与 IPv6 状态）** 及 **PassWall2 / Tailscale 状态卡片**。
- 修复 `re-ss-01-normalize-apk-feeds` 在 BusyBox 无 `stat` 环境下的兼容问题，并同时匹配 `downloads.immortalwrt.org` 与 `mirrors.vsean.net/openwrt` 下不存在的 9 个第三方源，消除与 `99-default-settings-chinese` 的执行顺序竞态及 QuickStart 首页软件源报错。
- 清除 LibWrt 默认写入 `dhcp.@dnsmasq[0]` 的 `min_cache_ttl='3600'` 与 `use_stale_cache='3600'`，避免 PassWall2 专有 dnsmasq 将 Xray FakeDNS 短 TTL 拉长到 1 小时，导致 Xray 重启后客户端缓存过期 FakeIP 无法解析代理域名。
- 修复 `tests/isolated-tproxy.py` 中 Xray 26.10.21 双栈 TPROXY 分离监听及 `freedom` 出站 `finalRules` 对隔离测试网段的放行。

## 0.1.0-rc.5

- 在 Tailscale 1.104.1 nftables 生成器中同时修复 packet/conntrack 标记的覆盖问题，保留其他组件的标记位，解决已定位的 PassWall2 IPv6 后续包标记截断机制。
- 固定 PassWall2 feed，移除其新加入的全局关闭源校验行为。按当前 LAN 前缀和实际策略优先级生成、清理 IPv4 TPROXY 回程规则；识别并备份迁移交接中的旧补丁。
- 增加 Linux 网络命名空间的双栈 TLS/UDP、源校验对照和重载测试。未做 RC5 真机刷写/NSS/QUIC 验收，不强开 IPv6 代理、不改变现有节点与分流。详情见 [双栈修复说明](docs/DUALSTACK-RC5.md)。

## 0.1.0-rc.4

- 保留配置升级时，沿用 LibWrt 备份记录的 Tailscale 开机自启选择：已启用的继续启用，原先禁用的保持禁用。全新安装或不保留配置升级时，默认关闭自启。
- 移除 QuickStart 首页顶部的两条兼容提示，保留 CPU 温度适配、RC3 的 Tailscale 与 FastNet 菜单，以及实际的软件源错误提示。

## 0.1.0-rc.3

- iStore 版预装 Tailscale 和 FastNet 的 LuCI 管理入口，并在构建和固件清单中检查两个界面及 FastNet 本体。
- Tailscale 管理后端使用与 OpenWrt 25.12 安全修复相同的源码。保留现有 Tailscale 配置和状态文件。
- FastNet 安装或升级后默认关闭，停用旧插件留下的 FastNet WAN 放行规则，保留其监听地址、端口和其他设置。
- 构建同时提供独立的管理插件 APK 和签名索引，供 RC2 只安装插件时核验使用。

## 0.1.0-rc.2

- 限制 LAN 缺公网 IPv6 前缀时的重复告警：首次仍立即记录，持续期间每接口最多每 15 分钟记录一次；保留 RA 生命周期为 0 的行为，不改现场 IPv6 配置。
- 将默认内存日志缓冲由 128 KiB 提高到 512 KiB；保留其他自定义值，不增加 eMMC 日志写入。
- 固定 LibWrt 和 LuCI 到本次真机基线，固定 ImmortalWrt packages 软件源到已核对的提交。使用上游 Xray 26.10.21 配方和 Go 1.27 构建，不再改写 Xray 的 Go 版本；上传前核对固件清单里的 Xray 版本。
- 刷入后需复测 WAN6、IPv6 RA、PassWall2（含 Reality、Hysteria2 和 DNS）、Tailscale、存储与 swap。
- 固定 QuickStart 后端和 LuCI 软件源到已核对的提交，保留关闭自动改网、隐藏 Docker 和首页状态兼容三项补丁。

## 0.1.0-rc.1

- 修复 nlbwmon 在 RE-SS-01/NSS 镜像上因 `nf_conntrack_netlink` 初始化时序导致的“服务运行但页面 0 条记录”：启动前重载模块，并将数据提交间隔从 `24h` 调整为 `5m`；保留 3 期数据库，正常使用几分钟后即可在 LuCI 看到统计记录。
- 按已在 RE-SS-01 真机核验的 UUID 持久化 `/mnt/storage` ext4 挂载，并以低优先级启用已确认的 512 MiB swap；固件只声明挂载，不包含 `mkfs`、`mkswap` 或其他分区覆盖操作。
- 增加 storage/swap 启动后核验、回滚和异常分区不自动接管的文档；Docker 仍不纳入基线。
- 这是稳定候选版本（Release Candidate），仍需完成重启、断电重启、PassWall2、双频无线和 WAN/LAN 隔离验收后，才可转为正式稳定版。

## 0.1.0-beta.9

- 修复 RE-SS-01 QuickStart 首页 CPU 温度始终显示 `0℃`：新增 Qualcomm thermal-zone 兼容读取端点，优先读取 `cpu-thermal`，并让首页仅在上游温度字段为空时合并该值。
- 增加温度读取脚本、LuCI 认证端点、QuickStart 前端适配器和 fixture 回归测试；不修改标准 LuCI 温度显示，也不自动修改存储分区或 swap 策略。

## 0.1.0-beta.8

- 修复 PassWall2 全局主开关与 init 启动项状态脱节：全局开关为 0 时保持核心关闭，但不再把 init 服务留在“已禁用”；用户在 LuCI 打开主开关并保存后可直接启动，重启后也能保持一致。
- 增加回归契约，覆盖默认关闭、不误启动和用户启用后自动启动三种状态；不改变节点、DNS 或分流规则。

## 0.1.0-beta.7

- 修复 PassWall2 首次启动或升级后把内置 `examplenode` 当作默认节点的问题：当且仅当存在一个真实节点时自动同步 `default_node`；没有节点或存在多个节点时保留占位值并记录警告，不擅自猜选。
- 将 RE-SS-01 PassWall2 同步服务排在 stock PassWall2 服务之前，并以实际 `xray` 进程和活动 ACL 同时判断 Core 是否运行，避免 LuCI 状态与真实进程不一致。
- 从两个变体移除 Docker/Dockerman，并从 iStore QuickStart 首页移除 Docker 能力卡片，降低固件体积与常驻依赖；如需容器应另行制作专用构建。
- 修复 2.4 GHz 信道分析图表在隐藏 radio 标签初始化时宽度为 0、导致信道标签挤在左侧的问题；图表改为在对应标签可见后初始化。
- 保留 Xray 26.9.9、DirectFront/DirectGame 直连映射和默认关闭策略；Reality、Hysteria2 各 30 分钟无 OOM、节点切换及断电重启仍需真机验收。

## 0.1.0-beta.6

- 持久化 PassWall2 内置 `DirectFront`、`DirectGame` 到“直连”，并在构建阶段对上游 `0_default_config` 做严格、幂等的映射校验，避免自定义直连域名意外落到默认代理节点。
- 增加 RE-SS-01 PassWall2 启动同步服务：默认仍为关闭；用户把主开关设为 1 后，重启时自动同步 init 启用状态并启动服务，避免 LuCI 主开关与启动项分离。
- 保留 Xray 26.9.9 与临时运行目录修复。未自动挂载未知 swap 或改变内存策略；Reality/Hysteria2 的 30 分钟 OOM、节点切换和断电重启仍需真机验收。

## 0.1.0-beta.5

- 将 `xray-core` 从 26.3.27 升级到已验证的 26.9.9，修复 PassWall2 tunnel UDP DNS 入站问题；为 LibWrt 现有 Go 1.26 构建环境加入受保护的 `go.mod` 兼容补丁。
- 保留 beta.4 的 Go 模块缓存修复，并继续保持 PassWall2 默认关闭；需在真机上分别验证 Reality、Hysteria2、本地 DNS 和 LAN DNS。

## 0.1.0-beta.4

- 修复 GitHub Actions 下载清理步骤递归删除 `openwrt/dl/go-mod-cache` 中小于 1 KiB 的 Go 源文件，避免 AdGuard Home 报告 `internal/*` 依赖不存在。
- 提升下载缓存 schema 到 `go-mod-cache-v2`，淘汰 beta.3 运行产生的损坏模块缓存；保留 PassWall2、QuickStart、Samba 和 ttyd 的 beta.3 修复。
- 继续保持 iStore 为 Prerelease，PassWall2、MosDNS、AdGuard Home、Docker、Tailscale、Samba 和 SQM 默认关闭。

## 0.1.0-beta.3

- 修复 PassWall2 启动前运行目录初始化和 Xray 临时链接替换逻辑；PassWall2 仍默认关闭，手动启动后才接管流量。
- 清理已确认失效的 9 个运行时 APK 软件源，保留官方源与 iStore compat 源。
- iStore 变体加入 `luci-app-samba4`、`samba4-server` 和 `block-mount`；Samba 默认关闭，不创建共享或开放端口。
- 构建阶段拒绝带有 `/usr/sbin/smbd` 直接 `file.exec` 只读 ACL 的旧 Samba LuCI 源，只接受限制为 `/usr/sbin/smbd -V` 的安全 ACL。
- LAN 地址重载后为 ttyd 增加 LAN 侧安全重绑定和去抖；不新增 WAN 入口。
- 将 SQM 默认接口改为 `wan`，继续默认关闭，并保留 NSS 兼容性单独验收要求。
- QuickStart 首页增加 RE-SS-01 兼容提示：CPU/Wi-Fi 温度以标准 LuCI 状态页为准，可写空间以 `/overlay` 挂载点为准。
- `storage` 分区和 swap 仍不自动挂载、格式化或启用，Docker 与 Samba 数据目录须在核验分区后手动配置。
- 本版本仍为 Prerelease；云编译成功后必须完成真机启动、网络、服务、重启和断电重启验收。

## 0.1.0-beta.2

- 禁用 QuickStart 的 `startdhns` 自动改网服务及 WAN 接口事件钩子，避免开机或网络重载时改写 RE-SS-01 的 LAN、WAN 与 DHCP 配置。
- 保留 QuickStart Dashboard、iStore 软件中心、Argon 标准 LuCI 页面和 LAN 侧 Web 终端。
- 网络配置统一交给标准 LuCI；QuickStart 网络向导在此设备上不受支持。
- `0.1.0-beta.1` 已出现重启后 DHCP、ARP、LAN 和管理后台网络失效，停止推荐并保留为问题复现记录。

## 0.1.0-beta.1

- 首个 iStoreOS Dashboard 实验版本。
- 新增 QuickStart 登录落地首页；普通 LuCI 页面继续使用 Argon，Bootstrap 作为恢复主题。
- 新增 iStore 软件中心与 LAN 侧 LuCI Web 终端组件。
- 保留 Argon 稳定版的公共网络、DNS、容器、Tailscale、SQM 与流量统计组件。
- 发布类型固定为 Prerelease，且不设为 GitHub Latest。
- 云构建成功后仍需完成 RE-SS-01 真机物理验收，才能考虑合并到 `main`。

## 1.0.0

- 建立 Argon 稳定产品版本线。
- 保留已在 RE-SS-01 真机验证可启动的 Argon 固件配置。
- 标准 LuCI 页面默认使用 Argon，并保留 Bootstrap 恢复主题。
- PassWall2、MosDNS、AdGuard Home、Docker、Tailscale 和 SQM 首次启动保持关闭；nlbwmon 启用并保留 3 期数据库。
- 正式 Release 可标记为 GitHub Latest，作为 iStore beta 完成硬件验收前的稳定推荐。
