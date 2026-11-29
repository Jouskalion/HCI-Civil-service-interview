import { $, badge, btn, date, empty, esc, heading, icon, modal, statusNames } from './ui.js';
import { appState } from './state.js';
import { api } from './api.js';

export function roomsView() {
  $("#main").innerHTML =
    heading(
      appState.user.role === "candidate" ? "我的面试房间" : "面试房间管理",
      "按计划参加练习，清晰掌握候考、面试与归档进度。",
      appState.user.role === "admin"
        ? btn(icon("plus") + " 创建面试房间", "create", "primary")
        : btn(icon("help") + " 练习指南", "guide"),
    ) +
    `<section class="hero"><div><span class="eyebrow">A CALM START. A CONFIDENT ANSWER.</span><h2>准备充分，表达更从容</h2><p>进入候考房间后先检查设备。正式面试由主考官开始，音视频连接需要你主动开启。</p></div><div class="flow"><span><b>01</b> 进入候考</span>→<span><b>02</b> 设备自检</span>→<span><b>03</b> 正式面试</span></div></section><div class="stats">${[
      ["全部房间", appState.rooms.length, "已分配的模拟场次"],
      [
        "待开始",
        appState.rooms.filter((x) => x.status === "waiting").length,
        "提前检查设备与环境",
      ],
      [
        "进行中",
        appState.rooms.filter((x) => x.status === "active").length,
        "按主考官指引参与",
      ],
      [
        "已结束",
        appState.rooms.filter((x) => x.status === "ended").length,
        "归档后查看成绩反馈",
      ],
    ]
      .map(
        ([a, b, c]) =>
          `<div class="stat"><span>${a}</span><strong>${b}</strong><small>${c}</small></div>`,
      )
      .join("")}</div><section class="panel"><div class="tabs">${[
      ["all", "全部场次"],
      ["structured", "结构化面试"],
      ["group", "无领导小组"],
    ]
      .map(
        ([a, b]) =>
          `<button class="${appState.roomFilter === a ? "active" : ""}" data-act="filter" data-value="${a}">${b}</button>`,
      )
      .join(
        "",
      )}</div><div class="toolbar"><input id="room-search" aria-label="搜索房间" placeholder="搜索房间名称或编号"><span class="spacer"></span><label>房间状态<select id="status-filter"><option value="all">全部状态</option>${Object.entries(
      statusNames,
    )
      .map(([k, v]) => `<option value="${k}">${v}</option>`)
      .join(
        "",
      )}</select></label>${btn(icon("refresh") + " 刷新", "reload", "small")}</div><div id="room-table"></div></section><div class="notice" style="margin-top:22px">预置场次与历史成绩均为教学模拟数据。新建正式音视频练习房间默认要求设备自检，也可明确选择文字演练模式。</div>`;
  roomTable();
}

export function roomTable() {
  const q = ($("#room-search")?.value || "").toLowerCase(),
    s = $("#status-filter")?.value || "all",
    rs = appState.rooms.filter(
      (r) =>
        (appState.roomFilter === "all" || r.kind === appState.roomFilter) &&
        (s === "all" || r.status === s) &&
        (r.title + "RM" + String(r.id).padStart(4, "0"))
          .toLowerCase()
          .includes(q),
    );
  $("#room-table").innerHTML = rs.length
    ? `<div class="table-wrap"><table><thead><tr><th>面试房间</th><th>面试形式</th><th>主考官</th><th>计划时间</th><th>时长 / 考生</th><th>状态</th><th>操作</th></tr></thead><tbody>${rs.map((r) => `<tr><td><strong>${esc(r.title)}</strong><small>RM${String(r.id).padStart(4, "0")}</small></td><td>${badge(r.kind)}</td><td>${esc(r.chief)}</td><td>${date(r.scheduled)}</td><td>${r.duration / 60} 分钟 · ${r.candidate_count} 人</td><td>${badge(r.status)}</td><td>${btn(r.status === "waiting" ? "进入候考房间" : r.status === "active" ? "进入面试房间" : r.published ? "查看成绩" : "评分与归档", "enter", r.status === "waiting" ? "primary small" : "small", `data-id="${r.id}"`)}</td></tr>`).join("")}</tbody></table></div>`
    : empty("暂无符合条件的房间", "调整筛选条件，或请管理员安排新的练习场次。");
}

export async function createDialog() {
  const { items } = await api("/users");
  modal(
    "创建面试房间",
    "分配参与者、题目与主考官，建立独立练习场次",
    `<form id="create-form"><div class="form-grid"><label class="field">房间名称<input name="title" required maxlength="80" placeholder="例如：综合能力结构化练习"></label><label class="field">面试形式<select name="kind"><option value="structured">结构化面试（1 位考生）</option><option value="group">无领导小组（2–6 位考生）</option></select></label><label class="field">计划开始时间<input type="datetime-local" name="scheduled" required value="${new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)}"></label><label class="field">总时长（分钟）<input name="duration" type="number" value="20" min="1" max="120" required></label></div><label class="field">考生</label><div class="checks">${items
      .filter((x) => x.role === "candidate")
      .map(
        (x) =>
          `<label><input type="checkbox" name="candidates" value="${x.id}"> ${esc(x.name)}</label>`,
      )
      .join(
        "",
      )}</div><label class="field">考官（1–3 位，须包含主考官）</label><div class="checks">${items
      .filter((x) => x.role === "examiner")
      .map(
        (x) =>
          `<label><input type="checkbox" name="examiners" value="${x.id}" checked> ${esc(x.name)}</label>`,
      )
      .join("")}</div><label class="field">主考官<select name="chief_id">${items
      .filter((x) => x.role === "examiner")
      .map((x) => `<option value="${x.id}">${esc(x.name)}</option>`)
      .join(
        "",
      )}</select></label><label class="field"><span id="question-rule">结构化面试题目（每行一道，最多 8 道）</span><textarea name="questions" required>群众反映办事流程复杂，你会如何提出改进建议？</textarea></label><label class="field">练习提示（可选）<input name="hint" maxlength="1000" value="先分析问题，再提出具体措施，最后说明如何验证改进效果。"></label><label class="check"><input name="allow_text" type="checkbox">允许文字演练（无需摄像头，明确标记设备未验证）</label><div class="inline-error" role="alert"></div><div class="dialog-footer"><button class="btn primary">创建并分配</button></div></form>`,
  );
  const form = $("#create-form");
  function updateQuestionRule() {
    const group = form.elements.kind.value === "group";
    $("#question-rule").textContent = group
      ? "小组讨论题（三个阶段共用一道题）"
      : "结构化面试题目（每行一道，最多 8 道）";
    const count = form.elements.questions.value.split("\n").filter((line) => line.trim()).length;
    form.elements.questions.setCustomValidity(
      group && count > 1 ? "小组面试请填写一道讨论题" :
      !group && count > 8 ? "结构化面试最多可填 8 道题" : ""
    );
  }
  form.elements.kind.addEventListener("change", updateQuestionRule);
  form.elements.questions.addEventListener("input", updateQuestionRule);
}
