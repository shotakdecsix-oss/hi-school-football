import { html } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';

export function SuccessIcon({ name }) {
  return html`<${LineIcon} name=${name} className="sx-icon"/>`;
}

export function SuccessHeading({ icon, label, children }) {
  return html`<header class="sx-card-head"><span class="sx-card-icon"><${SuccessIcon} name=${icon}/></span>
    <div>${label ? html`<span class="eyebrow">${label}</span>` : null}<h2>${children}</h2></div>
  </header>`;
}
