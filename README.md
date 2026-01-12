# ONVIF CLI Debug Tool

一个用于局域网 ONVIF 摄像头发现与能力分析的 CLI 工具，重点判断是否可能支持 two-way audio（双向语音）。

## 功能

- WS-Discovery 扫描局域网 ONVIF 设备
- 交互式选择设备并进行能力探测
- 展示 Device / Media / Events / PTZ / Imaging 能力
- 聚焦 two-way audio 相关信号并给出结论
- 支持 `--json` 输出便于二次消费

## 安装与运行

```bash
pnpm install

# 通过 tsx 运行
pnpm tsx src/cli.ts discover

# 或使用本地 bin（依赖安装后）
./node_modules/.bin/onvif-cli discover
```

## CLI 示例

```bash
# 发现并交互式检查
pnpm tsx src/cli.ts discover

# 直接检查指定 XAddr
pnpm tsx src/cli.ts inspect --xaddr http://192.168.50.56/onvif/device_service

# JSON 输出
pnpm tsx src/cli.ts discover --json

# 获取 RTSP 流地址（通过 ONVIF GetStreamUri）
pnpm tsx src/cli.ts inspect --xaddr http://192.168.50.56/onvif/device_service --rtsp

# 探测 RTSP Backchannel（DESCRIBE + SDP），并记录收发日志
pnpm tsx src/cli.ts inspect --xaddr http://192.168.50.56/onvif/device_service --rtsp-probe

# 使用指定 RTSP URL 探测 Backchannel
pnpm tsx src/cli.ts inspect --xaddr http://192.168.50.56/onvif/device_service --rtsp-probe rtsp://192.168.50.56:554/stream

# 指定 RTSP 日志输出目录
pnpm tsx src/cli.ts inspect --xaddr http://192.168.50.56/onvif/device_service --rtsp-probe --rtsp-log-dir ./logs/rtsp
```

`--json` 模式下，结构化结果输出到 stdout，交互提示输出到 stderr，便于脚本解析。

## CLI 用法

```bash
onvif-cli discover [options]
onvif-cli inspect --xaddr <url> [options]
```

全局选项：

- `--json` 输出 JSON 结果（stdout），交互提示输出到 stderr

discover 选项：

- `--rtsp` 通过 ONVIF GetStreamUri 拉取每个 profile 的 RTSP URL
- `--rtsp-probe [url]` 触发 RTSP backchannel 探测；不传 URL 时使用发现的 StreamUri
- `--rtsp-log-dir <dir>` 指定 RTSP 日志目录（默认 `./logs/rtsp/`）

inspect 选项：

- `--xaddr <url>` ONVIF device_service 地址（必填）
- `--username <name>` 设备用户名
- `--password <pass>` 设备密码
- `--rtsp` 通过 ONVIF GetStreamUri 拉取每个 profile 的 RTSP URL
- `--rtsp-probe [url]` 触发 RTSP backchannel 探测；不传 URL 时使用发现的 StreamUri
- `--rtsp-log-dir <dir>` 指定 RTSP 日志目录（默认 `./logs/rtsp/`）

交互行为：

- `discover` 会让你选择设备并询问认证方式
- `inspect` 若未提供用户名/密码，会进入认证选择流程

## Two-way Audio 判断逻辑

Two-way audio 只基于 RTSP Backchannel 探测结果（DESCRIBE + SDP），不会再使用 ONVIF profiles/capabilities 做最终裁决。ONVIF 字段只会作为能力提示，不影响结论。

## Backchannel 判断逻辑

当启用 `--rtsp-probe` 时，会对 RTSP 发送 `DESCRIBE` 并解析 SDP：

- 请求携带 `Require: www.onvif.org/ver20/backchannel` 与 `Accept: application/sdp`。
- 返回 `551 Option not supported` 直接判定为不支持。
- SDP 中 audio media 包含 `a=sendonly` 或 `a=sendrecv` 判定为支持。
- 只有 `recvonly` 或缺少方向属性时判定为 Inconclusive。

日志会写入 `./logs/rtsp/`，每次 probe 生成独立文件。

## 可扩展方向

- RTSP URL 探测与媒体播放
- ONVIF Backchannel（对讲）实现
- WebRTC / SIP / 自定义媒体桥接
- 设备配置修改、预设位管理、事件订阅

## 项目结构

```
src/
  cli.ts
  commands/
    discover.ts
    inspect.ts
  onvif/
    discovery.ts
    device.ts
    profiles.ts
    capabilities.ts
    twoWayAudioAnalyzer.ts
  ui/
    interactive.ts
    output.ts
  types/
    onvif.ts
```
