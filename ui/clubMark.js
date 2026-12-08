// クラブ名の横の小さな色の印（飾り。読み上げない）
import { html } from './vendor/preact-htm.js';
import { clubKit } from '../data/clubColors.js';

export function ClubMark({ name }) {
  const kit = clubKit(name);
  return kit ? html`<i class="sx-club-mark" style=${`background:${kit.main}`} aria-hidden="true"></i>` : null;
}
