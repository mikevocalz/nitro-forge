// Confine a studio's stylesheet to `.forge-studio`, so its Tailwind reset and
// `!important` utilities cannot reach the page that embeds it. `:where` keeps
// every selector's specificity unchanged.
import { createRequire } from 'node:module';

// Vite's own PostCSS: the repo has no direct dependency on it.
const app = createRequire(new URL('../../apps/studio-preview/package.json', import.meta.url));
const postcss = createRequire(app.resolve('vite'))('postcss');

const scope = ':where(.forge-studio)';
const roots = /^(?::root|:host|html|body)(?=$|[\s,.:[>+~])/;

export function scopeSelector(selector) {
  const s = selector.trim();
  if (s.includes('.forge-studio')) return s;
  if (roots.test(s)) return s.replace(roots, scope);
  // Theme attributes sit on the studio element itself.
  if (s.startsWith('[data-theme')) return `${scope}${s}, ${scope} ${s}`;
  // The reset and Tailwind's variable defaults also have to reach the element.
  if (s === '*' || /^(::?)(before|after|backdrop)$/.test(s)) return s === '*' ? `${scope}, ${scope} *` : `${scope} ${s}`;
  return `${scope} ${s}`;
}

export function scopeCss(css) {
  const tree = postcss.parse(css);
  tree.walkRules(rule => {
    for (let up = rule.parent; up; up = up.parent) {
      if (up.type === 'atrule' && /keyframes$/.test(up.name)) return;
      if (up.type === 'rule') return; // Nested rules inherit the scope.
    }
    rule.selectors = rule.selectors.map(scopeSelector);
  });
  return tree.toString();
}
