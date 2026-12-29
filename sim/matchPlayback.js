import { createScout } from '../engine/extremeScout.js';

const commands = {
  tactics: (session, data) => session.tactics(data.tactics),
  zones: (session, data) => session.zones(data.zones, data.gone, data.roles),
  swap: (session, data) => session.swap(data.a, data.b),
  cancel: (session, data) => session.cancel(data.ref),
  sub: (session, data) => session.substitute(data.slot, data.bench),
  injurySub: (session, data) => session.injurySub(data.slot, data.bench),
};

// 観戦の一時状態。記録に残るのは、実際に反映された操作だけ。
export class MatchPlayback {
  constructor(session) {
    this.session = session;
    this.scout = createScout();
    this.observing = false;
    this.pending = [];
    this.deadline = 0;
    this.scoutCount = 0;
    this.scoutTotal = 0;
    this.scoutMax = 0;
  }

  updateScout() {
    const before = performance.now();
    this.scout.update(this.session.match);
    const ms = performance.now() - before;
    this.scoutCount++;
    this.scoutTotal += ms;
    this.scoutMax = Math.max(this.scoutMax, ms);
  }

  view(view, interventionError = '') {
    const scene = this.observing && !view.finished ? this.scout.scene(this.session.match) : null;
    return { ...view, extremeActive: scene ? scene.kind === 'TC' ? 'special' : 'active' : null,
      extremeTeam: scene?.k, pendingActions: this.pending.length, interventionError: interventionError || view.interventionError || '',
      scoutTiming: { count: this.scoutCount, total: this.scoutTotal, max: this.scoutMax } };
  }

  intervene(type, data) {
    const {session} = this;
    const t = session.match.t;
    const hold = this.observing ? this.scout.holdUntil(session.match) : t;
    if (hold > t || this.pending.length) {
      this.deadline = Math.max(hold, this.deadline);
      this.pending.push({ type, data });
      return this.view(session.view());
    }
    const view = commands[type](session, data);
    if (this.observing) this.updateScout();
    return this.view(view);
  }

  advance({ until, stops, trail, observe = false, speed, chanceSpeed, target, highlight = false, skip = false }) {
    const {session} = this;
    if (!observe && this.observing) this.scout.reset();
    this.observing = observe;
    const errors = [], cues = [], frames = [], kicks = [], posts = [];
    let view;
    for (;;) {
      const boundary = this.pending.length ? this.deadline : Infinity;
      // 動きの少ない時間は、コマを作らずに次の見せる所まで進める（B236）。見せる区間の中では、区間の終わりを越えない。
      const plan = skip && !highlight ? session.skipPlan() : null;
      const end = plan?.end ?? Infinity, limit = Math.min(target ?? Infinity, boundary);
      view = highlight ? session.highlight(limit, stops, trail)
        : plan?.to !== undefined ? { ...session.advance(Math.min(plan.to, limit), stops, 0), skipped: true }
        : speed === undefined
        ? session.advance(Math.min(until, boundary, end), stops, trail)
        : session.watch(speed, chanceSpeed, Math.min(limit, end), stops, trail);
      cues.push(...view.cues);
      if (view.kicks) kicks.push(...view.kicks);
      if (view.posts) posts.push(...view.posts);
      if (view.trail) frames.push(...view.trail);
      if (observe && !view.finished) this.updateScout();
      let changed = false;
      while (this.pending.length && !view.finished && session.match.t >= this.deadline) {
        const hold = observe ? this.scout.holdUntil(session.match) : session.match.t;
        if (hold > session.match.t) { this.deadline = hold; break; }
        const {type, data} = this.pending.shift();
        try {
          commands[type](session, data);
          changed = true;
          if (observe) this.updateScout();
        } catch (error) { errors.push(error.message); }
      }
      if (changed) view = { ...view, ...session.view() };
      if (view.finished) this.pending = [];
      if (view.finished || view.stopped || speed !== undefined || highlight || plan || view.frame.t >= until) break;
    }
    return this.view({ ...view, cues, kicks: kicks.slice(-40), posts, ...(trail > 0 ? { trail: frames.slice(-trail) } : {}) }, errors.join('／'));
  }
}
