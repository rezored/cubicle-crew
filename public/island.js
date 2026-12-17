// „Остров“ (Electron, ?island): хапче горе в средата на екрана вместо офиса в ъгъла. По една точка на сесия
// (форма/цвят на състоянието); някой те чака -> червено с името. Мишката над него -> Electron го разгъва в офиса
// (IPC 'island' true), излезе ли -> обратно хапче. Докато е свит, сцената не се рисува (както лентата).
import { STATES, T } from './config.js';

const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };

export class Island {
  constructor(model, office, ui) {
    this.model = model; this.office = office; this.ui = ui;
    this.root = el('div', null, document.body);
    this.root.id = 'island';
    this.min = true; this.last = 0; this.key = ''; this.w = 0;
    document.body.classList.add('island', 'island-min');
    window.pixelOffice?.onIsland?.((open) => this.set(!open));
  }

  set(min) {
    if (min === this.min) return;
    this.min = min;
    document.body.classList.toggle('island-min', min);
    this.key = ''; // при свиване – наново (и пак казва широчината)
  }

  render(now) {
    if (!this.min || now - this.last < 250) return;
    this.last = now;
    const leads = [...this.office.actors.values()].filter((a) => !a.agent.subagent).sort((a, b) => a.joinSeq - b.joinSeq);
    const waiting = [...this.office.actors.values()].filter((a) => a.vstate === 'waiting');
    const dots = leads.slice(0, 8).map((a) => a.vstate);
    const who = waiting.length ? (waiting.length === 1 ? T.island.one(this.name(waiting[0])) : T.island.many(waiting.length)) : '';
    const key = `${dots.join(',')}|${who}`;
    if (key === this.key) return;
    this.key = key;
    this.root.textContent = '';
    const box = el('span', 'in', this.root); // съдържанието – по него се мери широчината (хапчето е колкото прозореца)
    this.root.classList.toggle('wait', !!who);
    this.root.title = T.island.hint;
    const row = el('span', 'dots', box);
    if (!dots.length) { const i = el('i', null, row); i.dataset.state = 'idle'; i.className = 'none'; }
    for (const st of dots) { const i = el('i', null, row); i.dataset.state = st; i.style.background = STATES[st].color; }
    if (leads.length > 8) el('small', null, box).textContent = `+${leads.length - 8}`;
    if (who) el('b', null, box).textContent = who;
    // широчината на хапчето -> Electron нагласява прозореца
    const w = Math.ceil(box.getBoundingClientRect().width) + 28; // + padding 12+12 + малко
    if (w !== this.w) { this.w = w; window.pixelOffice?.islandSize?.(w); }
  }

  name(a) { return this.ui.displayName((this.office.leadOf(a) || a).agent); }
}
