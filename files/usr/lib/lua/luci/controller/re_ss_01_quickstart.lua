module("luci.controller.re_ss_01_quickstart", package.seeall)

local http = require "luci.http"
local jsonc = require "luci.jsonc"
local sys = require "luci.sys"

local temperature_helper = "/usr/libexec/re-ss-01-cpu-temperature"

function index()
	local page = entry({"admin", "status", "re_ss_01_cpu_temperature"}, call("cpu_temperature"), nil)
	page.leaf = true
	page.dependent = false

	local summary = entry({"admin", "status", "re_ss_01_home_summary"}, call("home_summary"), nil)
	summary.leaf = true
	summary.dependent = false
end

function cpu_temperature()
	local value = sys.exec(temperature_helper .. " 2>/dev/null"):gsub("%s+$", "")
	local temperature = tonumber(value)

	http.prepare_content("application/json")
	if not temperature then
		http.status(503, "temperature unavailable")
		http.write(jsonc.stringify({
			success = 1,
			error = "temperature unavailable"
		}))
		return
	end

	http.write(jsonc.stringify({
		success = 0,
		result = {
			cpuTemperature = temperature
		}
	}))
end

function home_summary()
	local fs = require "nixio.fs"
	local state_raw = fs.readfile("/var/run/netaudit/state.json")
	local state = state_raw and jsonc.parse(state_raw) or nil
	local sum = (type(state) == "table" and type(state.summary) == "table") and state.summary or {}

	local netifyd_running = sys.call("pidof netifyd >/dev/null 2>&1") == 0
	local netauditd_running = sys.call("pgrep -f 'lua /usr/sbin/netauditd' >/dev/null 2>&1") == 0
	local pw_running = sys.call("pidof xray >/dev/null 2>&1") == 0
		or sys.call("pgrep -f '/tmp/etc/passwall2' >/dev/null 2>&1") == 0
	local pw_enabled = (sys.exec("uci -q get passwall2.@global[0].enabled 2>/dev/null"):gsub("%s+$", "") == "1")
	local ts_running = sys.call("pidof tailscaled >/dev/null 2>&1") == 0
	local ts_enabled = sys.call("/etc/init.d/tailscale enabled >/dev/null 2>&1") == 0
	local ts_ip = ""
	if ts_running then
		local out = sys.exec("ip -4 -o addr show dev tailscale0 2>/dev/null") or ""
		ts_ip = out:match("inet%s+([0-9%.]+)") or ""
	end

	http.prepare_content("application/json")
	http.write(jsonc.stringify({
		success = 0,
		result = {
			netaudit = {
				running = netifyd_running and netauditd_running,
				netifyd = netifyd_running,
				netauditd = netauditd_running,
				tx_rate = tonumber(sum.tx_rate) or 0,
				rx_rate = tonumber(sum.rx_rate) or 0,
				proxy_tx_rate = tonumber(sum.proxy_tx_rate) or 0,
				proxy_rx_rate = tonumber(sum.proxy_rx_rate) or 0,
				direct_tx_rate = tonumber(sum.direct_tx_rate) or 0,
				direct_rx_rate = tonumber(sum.direct_rx_rate) or 0,
				today_proxy_tx = tonumber(sum.today_proxy_tx) or 0,
				today_proxy_rx = tonumber(sum.today_proxy_rx) or 0,
				today_direct_tx = tonumber(sum.today_direct_tx) or 0,
				today_direct_rx = tonumber(sum.today_direct_rx) or 0,
				active_device_count = tonumber(sum.active_device_count) or 0,
				device_count = tonumber(sum.device_count) or 0,
				active_dest_count = tonumber(sum.active_dest_count) or 0,
				dest_count = tonumber(sum.dest_count) or 0,
				proxy_dest_count = tonumber(sum.proxy_dest_count) or 0,
				direct_dest_count = tonumber(sum.direct_dest_count) or 0,
				mixed_dest_count = tonumber(sum.mixed_dest_count) or 0,
				ipv6_flow_count = tonumber(sum.ipv6_flow_count) or 0,
				ipv6_proxy_count = tonumber(sum.ipv6_proxy_count) or 0,
				ipv6_direct_count = tonumber(sum.ipv6_direct_count) or 0,
				ipv6_bypass_count = tonumber(sum.ipv6_bypass_count) or 0
			},
			passwall2 = {
				running = pw_running,
				enabled = pw_enabled
			},
			tailscale = {
				running = ts_running,
				enabled = ts_enabled,
				ip = ts_ip
			}
		}
	}))
end
