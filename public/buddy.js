// „Агент до прозореца си“ (Electron, buddy.html): едно човече с малко бюро, кацнало на горния ръб на прозореца,
// в който работи сесията. Прозорецът е прозрачен и кликовете минават през него (не пречи на нищо отдолу);
// мястото го нагласява electron/buddy.js. Данните (състояние, външен вид, под-агенти) идват от офиса през IPC 'buddy'.
import { STATES } from './config.js';
import { CharacterSprites, FH } from './sprites.js';
import { seatedPose } from './characters.js';
import { ENV } from './palette.js';
import { drawText } from './pixelfont.js';

export const BW = 40, BH = 40;     // сцената в логически пиксели (прозорецът е BW*2 × BH*2 DIP)
const DESK_Y = 30;                  // горният ръб на бюрото; отдолу до BH е лицевата страна
const SIT_ROW = 21;                 // редът от спрайта (24×32), който се пада на ръба на бюрото
const FRAME_MS = 66;

const canvas = document.getElementById('c'), ctx = canvas.getContext('2d');
let data = null, sprites = null, lookKey = '', since = performance.now(), scale = 2;
const me = { phase: Math.random() * 5000, fid: null };

function resize() {
  const dpr = window.devicePixelRatio || 1;
  scale = Math.max(1, Math.floor(Math.min(innerWidth * dpr / BW, innerHeight * dpr / BH)));
  canvas.width = BW; canvas.height = BH;
  canvas.style.width = `${(BW * scale) / dpr}px`; canvas.style.height = `${(BH * scale) / dpr}px`;
}
addEventListener('resize', resize);
resize();

function onData(d) {
  if (!d) return;
  if (!data || d.state !== data.state) since = performance.now();
  const k = JSON.stringify(d.look || null);
  if (k !== lookKey) { lookKey = k; sprites = d.look ? new CharacterSprites(d.look) : null; }
  data = d;
}
window.pixelOffice?.onBuddy?.(onData);
if (new URLSearchParams(location.search).has('debug')) window.__buddy = onData; // тестове: данни без Electron

function drawDesk(g, st) {
  g.fillStyle = ENV.deskTop; g.fillRect(2, DESK_Y, BW - 4, 3);
  g.fillStyle = ENV.deskTopHi; g.fillRect(2, DESK_Y, BW - 4, 1);
  g.fillStyle = ENV.deskFront; g.fillRect(3, DESK_Y + 3, BW - 6, BH - DESK_Y - 3);
  g.fillStyle = ENV.deskFrontDk; g.fillRect(3, BH - 1, BW - 6, 1); g.fillRect(3, DESK_Y + 3, BW - 6, 1);
  g.fillStyle = ENV.deskFrontHi; g.fillRect(BW / 2 - 4, DESK_Y + 5, 8, 1); // дръжка на чекмеджето
  // лаптоп отзад (виждаме капака) с точка в цвета на състоянието; чаша вдясно
  g.fillStyle = '#3a3e56'; g.fillRect(4, DESK_Y - 7, 9, 7);
  g.fillStyle = '#4c5574'; g.fillRect(4, DESK_Y - 7, 9, 1);
  g.fillStyle = STATES[st].color; g.fillRect(8, DESK_Y - 4, 1, 1);
  g.fillStyle = '#f2efe6'; g.fillRect(BW - 9, DESK_Y - 4, 4, 4);
  g.fillStyle = '#d8d2c4'; g.fillRect(BW - 5, DESK_Y - 3, 1, 2);
}

function frame() {
  const now = performance.now();
  ctx.clearRect(0, 0, BW, BH);
  if (data && sprites && STATES[data.state]) {
    const st = data.state, lt = now - since;
    const pose = seatedPose(st, lt, now, me);
    const f = sprites.frame(pose, null, STATES[st].color);
    const x = Math.round((BW - 24) / 2) + 2, y = DESK_Y - SIT_ROW;
    ctx.drawImage(f.body, 0, 0, 24, Math.min(FH, BH - y), x, y, 24, Math.min(FH, BH - y));
    drawDesk(ctx, st);
    ctx.drawImage(f.front, 0, 0, 24, Math.min(FH, BH - y), x, y, 24, Math.min(FH, BH - y));
    // чака теб: червено балонче с „!“ (мига)
    if (st === 'waiting' && Math.floor(now / 400) % 2 === 0) {
      ctx.fillStyle = '#e04a6b'; ctx.fillRect(BW - 11, 0, 7, 8); ctx.fillRect(BW - 10, 8, 2, 1);
      drawText(ctx, '!', BW - 8, 1.5 | 0, '#ffffff');
    }
    // под-агенти: „+N“ горе вляво
    if (data.subs > 0) {
      const s = `+${Math.min(9, data.subs)}`;
      ctx.fillStyle = 'rgba(20,16,28,.85)'; ctx.fillRect(1, 1, 9, 7);
      drawText(ctx, s, 2, 2, STATES.delegating.color);
    }
  }
  setTimeout(frame, FRAME_MS);
}
frame();
