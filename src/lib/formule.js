// Formule matematiche in LaTeX: $…$ dentro la frase, $$…$$ su una riga a sé.
import katex from 'katex';
import { esc } from './bib.js';

// Il dollaro che segue una cifra o una lettera è un prezzo («5$», «US$»), non l'inizio di una formula;
// e una formula non comincia né finisce con uno spazio («da $5 a $10»).
const DENTRO = String.raw`(?:\\[^\n]|[^$\\\n])`;
export const FORMULA = String.raw`\$\$((?:\\[^]|(?!\n[ \t]*\n)[^$\\])+?)\$\$|(?<![\p{L}\d\\$])\$(?![\s$])(${DENTRO}*?(?:\\[^\s]|[^\s$\\]))\$(?![\d$])`;

// I nomi usati nelle scuole italiane che LaTeX non conosce
const NOMI = { '\\sen': '\\operatorname{sen}', '\\arcsen': '\\operatorname{arcsen}', '\\mcm': '\\operatorname{mcm}', '\\MCD': '\\operatorname{MCD}' };

/** @returns {{html: string, errore: boolean}} */
export function formula(tex, aSe = false) {
  try {
    // fra due cifre la virgola è decimale: senza graffe LaTeX vi aggiunge uno spazio
    const html = katex.renderToString(tex.trim().replace(/(\d),(?=\d)/g, '$1{,}'), { displayMode: aSe, strict: 'ignore', trust: false, macros: { ...NOMI } });
    return { html, errore: false };
  } catch {
    return { html: `<code class="formula-errata" title="Formula da correggere">${esc(tex.trim())}</code>`, errore: true };
  }
}

export function formule(md) {
  const re = new RegExp(FORMULA, 'uy');
  md.inline.ruler.before('escape', 'formula', (st, silent) => {
    if (st.src[st.pos] !== '$') return false;
    re.lastIndex = st.pos;
    const m = re.exec(st.src);
    if (!m || !(m[1] ?? m[2]).trim() || re.lastIndex > st.posMax) return false;
    if (!silent) Object.assign(st.push('formula', '', 0), { content: m[1] ?? m[2], meta: { aSe: m[1] !== undefined } });
    st.pos += m[0].length;
    return true;
  });
  // Su una riga a sé: va riconosciuta prima degli elenchi e dei titoli, perché può contenere righe che cominciano con «-» o «=»
  md.block.ruler.before('fence', 'formula', (st, da, a, silent) => {
    if (st.sCount[da] - st.blkIndent >= 4) return false;
    const righe = [];
    for (let n = da; n < a; n++) {
      if (st.isEmpty(n) || (n > da && st.sCount[n] < st.blkIndent)) return false;
      righe.push(st.src.slice(st.bMarks[n] + st.tShift[n], st.eMarks[n]).trimEnd());
      const m = /^\$\$([^$]+)\$\$$/.exec(righe.join('\n'));
      if (m && m[1].trim()) {
        if (!silent) Object.assign(st.push('formula_a_se', '', 0), { block: true, content: m[1], map: [da, n + 1] });
        st.line = n + 1;
        return true;
      }
      if (!righe[0].startsWith('$$')) return false;
    }
    return false;
  }, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });
  md.renderer.rules.formula = (t, i) => formula(t[i].content, t[i].meta.aSe).html;
  md.renderer.rules.formula_a_se = (t, i) => `<div class="formula scorri" tabindex="0">${formula(t[i].content, true).html}</div>\n`;
}
