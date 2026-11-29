import { $, btn, closeModal, esc, icon, modal, phases, toast } from './ui.js';
import { appState } from './state.js';
import { api } from './api.js';
import { readDraft, syncDraft } from './drafts.js';

export function renderQuestions(d, isCandidate) {
  const r = d.room;
  const q = d.questions[r.current_question] || d.questions[0],
    groupMaterials = r.kind === "group" && r.status !== "waiting" ? d.questions.slice(1) : [],
    qkey = JSON.stringify([r.status, r.current_question, r.phase, q, groupMaterials]);
  if (qkey !== appState.questionKey) {
    appState.questionKey = qkey;
    $("#question-progress").textContent =
      r.kind === "group"
        ? "按阶段推进讨论"
        : `第 ${r.current_question + 1} / ${d.question_count} 题 · 全场共用倒计时`;
    $("#question").innerHTML = `<h3>${esc(q?.title)}</h3>${esc(q?.body)}`;
    for (const item of groupMaterials) {
      $("#question").insertAdjacentHTML("beforeend", `<h3>${esc(item.title)}</h3>${esc(item.body)}`);
    }
    $("#hint").textContent = [q, ...groupMaterials].map((item) => item?.hint).filter(Boolean).join(" / ") || "本题未设置提示。";
    $("#hint").classList.add("hidden");
    $("#stages").innerHTML =
      r.kind === "group"
        ? `<div class="stage">${phases.map((x, i) => `<span class="${i === r.phase ? "on" : ""}">${i + 1} ${x}</span>`).join("")}</div>`
        : "";
    $("#question-actions").innerHTML =
      isCandidate && r.status === "active"
        ? btn("答题提示", "hint", "ghost small")
        : "";
    $("#candidate-actions").innerHTML =
      isCandidate && r.status === "active"
        ? `${btn("提交作答要点", "answer", "primary")}<span id="answer-availability" class="muted"></span><div>${r.kind === "group" ? btn(icon("hand") + " 举手 / 放下", "hand", "small") : ""} ${btn("申请延时", "extension", "small")}</div>`
        : "";
  }
  updateAnswerControls();
}

export function answerBlockReason(questionId) {
  const r = appState.roomData?.room;
  if (r?.status !== "active") return "当前未在作答阶段";
  if (r.paused) return "主考官已暂停面试，恢复后可继续提交";
  if (Date.now() >= appState.deadlineLocal) return "答题时间已到，可向主考官申请延时";
  const current = appState.roomData.questions[r.current_question];
  if (questionId !== undefined && questionId !== current?.id) return "主考官已切换题目，请返回查看当前题";
  return "";
}

export function updateAnswerControls() {
  const button = $('[data-act="answer"]');
  if (button) {
    const reason = answerBlockReason();
    button.disabled = Boolean(reason);
    const status = $("#answer-availability");
    if (status.textContent !== reason) status.textContent = reason;
    const hand = $('[data-act="hand"]');
    if (hand) hand.disabled = Boolean(appState.roomData.room.paused);
  }
  const form = $("#answer-form");
  if (form && $("#dialog").open) {
    const reason = answerBlockReason(Number(form.elements.question_id.value));
    form.querySelector("button").disabled = Boolean(reason) || form.dataset.saving === "true";
    const status = form.querySelector(".answer-availability");
    if (status.textContent !== reason) status.textContent = reason;
  }
}

export function openAnswerDialog() {
  const reason = answerBlockReason();
  if (reason) return toast(reason);
  const q = appState.roomData.questions[appState.roomData.room.current_question];
  modal(
    "提交作答要点",
    "口头作答通过音视频进行；这里归档你填写的文字要点。",
    `<form id="answer-form"><label class="field">${esc(q.title)}<textarea name="content" required maxlength="10000">${esc(readDraft("answer-" + q.id)?.content ?? $("#note").value)}</textarea></label><input name="question_id" type="hidden" value="${q.id}"><span class="answer-availability muted" aria-live="polite"></span><div class="inline-error" role="alert"></div><div class="dialog-footer"><button class="btn primary">确认提交</button></div></form>`,
  );
}

export async function saveAnswer(f, value) {
  const question = Number(value.question_id);
  const reason = answerBlockReason(question);
  if (reason) throw new Error(reason);
  f.dataset.saving = "true";
  const entry = { content: value.content };
  const clean = await syncDraft("answer-" + question, entry, () =>
    api(`/rooms/${appState.roomId}/answer`, "POST", { ...entry, question_id: question }));
  if (!f.isConnected || !$("#dialog").open) return false;
  if (clean && f.elements.content.value === entry.content) closeModal();
  toast(clean ? "答题要点已归档" : "上一版答题要点已归档，新修改仍在草稿中");
  return true;
}
