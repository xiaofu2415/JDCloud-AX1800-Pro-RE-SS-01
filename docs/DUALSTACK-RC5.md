# RC5 双栈透明代理兼容修复

目标仅为京东云 AX1800 PRO `RE-SS-01`，profile `jdcloud_re-ss-01`，平台 `qualcommax/ipq60xx`。构建基线仍为 LibWrt `3431211a1883ec17e276a0a7cdef5ef22157beb1`，packages `fa25995d74a720c1c98bf6265d3dd8b4eb620d1f`，LuCI `d6167ea0645cbd1327708d85f94824f42d0eb872`。分支为 `feature/istoreos-quickstart`；产品版本 `0.1.0-rc.5`。这是 LibWrt 加 iStore Dashboard，不是完整官方 iStoreOS 移植。

## 归属与差异

1. **标记被截断的生成器是 Tailscale 1.104.1 的 nftables 后端。** `util/linuxfw/nftables_runner.go` 中 `makeConnmarkRestoreExprs()` 将完整包标记替换为 `ct mark & 0x00ff0000`。同一文件的 save 实现也覆盖连接标记。工程 packages 配方明确固定到该版本。`PSW2_SOCKET` 设置完整标记之后，此规则在另一个 base chain 中仍可执行；前一个 chain 的 accept 不会阻止后续 base chain。不能据此归咎于 NSS。
2. `patches/tailscale/950-connmark-preserve-foreign-bits.patch` 在生成处同时修复 save 和 restore，按 iptables CONNMARK 的掩码合并语义保留目标标记中掩码以外的全部位。Linux 6.12 上不用较新内核的寄存器间位运算：私有普通 chain 先保留外部位，再逐位复制八个掩码位，共九条规则；入口仍保留原有连接状态和非零检查。覆盖完整 PassWall2 标记与 Tailscale 自身标记，停止时清理私有 chain；补全单独某个地址族重载后的规则。Tailscale 配方 release 从 1 提升到 2，版本不变。
3. PassWall2 feed 固定到 `47d9e2846ae5721525f2e36486469bc76d7a904f`。该版本新增了全局清零 `rp_filter` 和 `src_valid_mark` 的处理；本工程明确移除该处理，不用关闭源地址校验掩盖冲突。`prepare-dualstack-compat.py` 对 nftables 生成器做 SHA-256 门禁，版本变化会停止构建。
4. 新的 `re-ss-01-tproxy-return` 在完整代理标记的 IPv4 查表策略之前，为 firewall 的 `lan` zone 所含网络的实际 L3 设备、main 表直连 LAN 前缀建立 `to LAN fwmark FULL lookup main`。目的限定 LAN，不影响其他目的或未标记流量。优先级从实际代理策略往前找空位；没有固定现场网段、桥名或偏好值。它避免 `src_valid_mark=1` 时，反向源验证将 LAN 源地址按代理表的 local default 解析到 lo。Linux 隔离测试设置严格源校验，以无回程策略失败、有策略恢复作为对照；这不等同于所有现场内核配置的证明。
5. PassWall2 加载/停止防火墙、fw4 include 重载及地址 hotplug 接入该 helper。只清理自己记录并精确匹配的规则，不删除其他用户策略。代理规则不存在时清理退出；不强开 IPv6 TProxy，不关闭 NSS，不改 DNS、节点、订阅或分流映射。

上游证据：[锁定的 Tailscale 配方](https://github.com/immortalwrt/packages/blob/fa25995d74a720c1c98bf6265d3dd8b4eb620d1f/net/tailscale/Makefile)、[Tailscale v1.104.1 生成器](https://github.com/tailscale/tailscale/blob/v1.104.1/util/linuxfw/nftables_runner.go)、[锁定的 PassWall2 生成器](https://github.com/Openwrt-Passwall/openwrt-passwall2/blob/47d9e2846ae5721525f2e36486469bc76d7a904f/luci-app-passwall2/root/usr/share/passwall2/nftables.sh)。

## 现场补丁升级与回滚

- `12-re-ss-01-legacy-mark` 只识别交接中四行、固定条件的 `95-pw2-lan-restore-mark.nft`，允许设备名不同。匹配则移动到 `/etc/re-ss-01-migrations/*.disabled`，移除已加载的同名临时 chain。任何额外或修改过的内容均原样保留，需人工复核；不会盲删用户 nftables 文件。
- `network.pw2_lan_mark_return` 仅在 section 类型、完整 mark、main lookup、实际 LAN 目的和选项集合均匹配时备份后迁移。保留未知选项或不同目的的用户策略。已存在更早的等价用户策略时不重复创建，也不在 stop 时删除用户策略。
- helper 的临时状态在 `/tmp/etc/passwall2/re-ss-01-return`；用户需要停用时随 PassWall2 stop 清理。回滚固件前如需恢复现场旧补丁，可从备份恢复，不能同时手动重复添加规则。不会自动刷写在线设备。

## 验证分层

- **工程测试**：原有 builder 全部检查；回程规则在不同前缀、不同设备名、偏好值占用、重复 start/sync/stop、代理禁用、已存在用户等价规则、UCI/nft 旧补丁迁移下的回归；Go 测试直接解释执行真实生成表达式，遍历全部 256 个掩码字节及随机组合，确认 packet/conntrack 外部位不被擦除。
- **Linux 隔离测试**：真实 netlink 安装修改后的 Tailscale 规则；重复启停及单地址族重建；透明 TCP relay 的 IPv4/IPv6 新建 TLS 连接，验证服务端观察到代理源地址；IPv6 直连对照；IPv4/IPv6 UDP echo；LAN 第二前缀；保留 rp_filter 和 src_valid_mark。透明 relay 与 PassWall2 等价 hook fixture用于隔离机制，不冒充完整 PassWall2/Xray 或私人节点测试。
- **产物验证**：Actions 完成后核对仅有 RE-SS-01 镜像、产品版本、构建提交、SHA-256、factory 对齐、插件清单及 Xray 26.10.21。上传 artifact，不创建 Release。
- **真机未验证**：本次不连接、重启或刷写在线设备；NSS 硬件开启场景、实际 PassWall2 节点/DNS 链、Reality/Hysteria2、QUIC 应用层、长时间负载、保留配置刷写后迁移与开机时序均仍需真机验收。隔离环境 UDP echo 不代表 QUIC 已通过。
- 交接所述 Firefly 200、Fonts 302、国内两站 200、双栈代理出口核验是**旧固件加现场补丁的既有证据**，不是 RC5 新镜像的真机验收，也不是所有 Adobe/UDP 流量的覆盖。

## ttyd 路径

iStore profile 已包含 `luci-app-ttyd`，Argon profile 未承诺该插件。锁定 LuCI 的菜单是 `admin/system/ttyd`，实际终端子页为 `/cgi-bin/luci/admin/system/ttyd/ttyd`；`/admin/services/ttyd/ttyd` 不在菜单中，404 不能证明缺包。本工程没有发现硬编码这个错误路径的入口，因此无需另装/暴露终端；继续保留现有 LAN 重绑定和 WAN 防火墙边界。上游：[菜单定义](https://github.com/immortalwrt/luci/blob/d6167ea0645cbd1327708d85f94824f42d0eb872/applications/luci-app-ttyd/root/usr/share/luci/menu.d/luci-app-ttyd.json)。
