import { $ } from './ui.js';
import { appState } from './state.js';

export function attachLocal() {
  for (const v of document.querySelectorAll(
    `[data-tile="${appState.user?.id}"] video,#checkvideo`,
  )) {
    v.srcObject = appState.stream;
    v.muted = true;
    if (appState.stream) v.play().catch(() => {});
  }
}

export function updateMediaStatus() {
  const el = $("#media-status");
  if (!el) return;
  const live = appState.stream?.getTracks().filter((t) => t.readyState === "live") || [],
    connected = [...appState.peers.values()].filter(
      (p) => p.pc.connectionState === "connected",
    ).length,
    failed = [...appState.peers.values()].some((p) =>
      ["failed", "disconnected"].includes(p.pc.connectionState),
    );
  let label =
    appState.roomData?.room.status === "ended"
      ? "面试已结束 · 设备已释放"
      : !appState.callActive
        ? live.length
          ? appState.hadCall
            ? "已断开通话 · 仅本地预览，未向他人发送"
            : "仅本地预览 · 未向他人发送音视频"
          : "设备未开启 · 未向他人发送音视频"
        : connected
          ? `通话已连接 ${connected} 人 · ${live.some((t) => t.kind === "audio" && t.enabled) ? "麦克风开启" : "麦克风静音"} · ${live.some((t) => t.kind === "video" && t.enabled) ? "摄像头开启" : "摄像头关闭"}`
          : failed
            ? "通话连接中断 · 正在尝试恢复"
            : appState.peers.size
              ? "正在建立通话连接 · 等待连接成功"
              : "等待其他参与者连接 · 尚未向他人发送";
  el.textContent = label;
  el.className = connected ? "media-state sending" : "media-state local";
  const own = $(`[data-tile="${appState.user?.id}"] .tile-status`);
  if (own)
    own.textContent = connected
      ? "通话已连接"
      : appState.callActive
        ? "等待通话连接"
        : live.length
          ? "仅本地预览"
          : "设备未开启";
}
