// Şerit sığdırma: Word'ün eklenti şeridini nasıl dizdiğinin bir modeli ve Vefeyât'ın
// komutlarını Künye sekmesinin yanındaki boşluğa sığdıran yerleşim.
//
// Model (Word 365, Windows, %100 ölçek; Künye şeridinin ekran görüntüsünden ölçüldü):
// - Bir grubun ilk n−3 denetimi büyük düğme, son üçü küçük düğmelerden bir sütun olur
//   (n ≤ 3 ise hepsi büyük). Altıdan çok denetim olmaz.
// - Büyük düğmenin etiketi en çok iki satıra bölünür (boşlukta ya da "/" sonrasında,
//   en geniş satırı en kısa tutacak yerden); genişliği en geniş satır + 12, en az 56 px.
// - Küçük düğme: 16 px simge + 8 px boşluk + yazı + 14 px; sütun en genişine göre.
// - Açılır menü düğmesinde etiketin yanında ok vardır: + 12 px.
// - Grubun iki yanı toplam 10 px; grup adı da sığmalı.
// Yazı genişlikleri Segoe UI 9 pt'ye denk gelen bir tablodan (Liberation Sans, 14,39 px;
// ölçülen 19 etikette ±3 px). Künye'nin dört grubu için model 406/211/164/134 px verir,
// ekranda 413/216/164/136 px.

const CHARS = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~çÇğĞıİöÖşŞüÜâÂîÎûÛêÊôÔ’‘“”–—…·ʿʾ";
const WIDTHS = [4,4,5.11,8.01,8.01,12.8,9.6,2.75,4.79,4.79,5.6,8.41,4,4.79,4,4,8.01,8.01,8.01,8.01,8.01,8.01,8.01,8.01,8.01,8.01,4,4,8.41,8.41,8.41,8.01,14.61,9.6,9.6,10.39,10.39,9.6,8.79,11.2,10.39,4,7.2,9.6,8.01,11.99,10.39,11.2,9.6,11.2,10.39,9.6,8.79,10.39,9.6,13.59,9.6,9.6,8.79,4,4,4,6.75,8.01,4.79,8.01,8.01,7.2,8.01,8.01,4,8.01,8.01,3.2,3.2,7.2,3.2,11.99,8.01,8.01,8.01,8.01,4.79,7.2,4,8.01,7.2,10.39,7.2,7.2,7.2,4.81,3.74,4.81,8.41,7.2,10.39,8.01,11.2,4,4,8.01,11.2,7.2,9.6,8.01,10.39,8.01,9.6,4,4,8.01,10.39,8.01,9.6,8.01,11.2,3.2,3.2,4.79,4.79,8.01,14.39,14.39,4.79,4.79,4.79];
const WIDTH = new Map([...CHARS].map((c, i) => [c, WIDTHS[i]]));
const FALLBACK = 8;

export const textWidth = (s) => [...s].reduce((sum, c) => sum + (WIDTH.get(c) ?? FALLBACK), 0);

/** A large button's label in (at most) two lines, the widest line as narrow as possible. */
export function labelLines(label) {
  const breaks = [];
  for (let i = 1; i < label.length; i++) {
    if (label[i] === " ") breaks.push([label.slice(0, i), label.slice(i + 1)]);
    else if (label[i - 1] === "/") breaks.push([label.slice(0, i), label.slice(i)]);
  }
  let best = [label];
  for (const lines of breaks) if (Math.max(...lines.map(textWidth)) < Math.max(...best.map(textWidth))) best = lines;
  return best;
}

const MENU_ARROW = 12;
export const largeWidth = (c) => Math.max(56, Math.max(...labelLines(c.label).map(textWidth)) + 12 + (c.menu ? MENU_ARROW : 0));
export const smallWidth = (c) => 16 + 8 + textWidth(c.label) + 14 + (c.menu ? MENU_ARROW : 0);

/** Width of a group of controls ({ label, menu? }) laid out the way Word does. */
export function groupWidth(label, controls) {
  if (controls.length > 6) throw new Error(`${label}: more than six controls`);
  const large = controls.length <= 3 ? controls : controls.slice(0, controls.length - 3);
  const small = controls.length <= 3 ? [] : controls.slice(-3);
  const body = large.reduce((sum, c) => sum + largeWidth(c), 0) + (small.length ? Math.max(...small.map(smallWidth)) : 0);
  return Math.round(10 + Math.max(body, textWidth(label) + 10));
}

/**
 * Lays out commands in groups within `budget` pixels.
 * groups: [{ id, label, commands: [{ id, label, priority, menu?, keep? }] }] in ribbon order;
 * in each group the commands are in priority order and keep: true ones (the menus that take
 * what does not fit) come last. Every combination of "the first k commands of each group stay
 * on the ribbon" is tried (keep commands always stay); a group with nothing but keep commands
 * may hand them to the group before it (which then takes its labelWithNext, if it has one). The layout kept is the one that fits and keeps the
 * most priority on the ribbon, then the narrower one.
 * Returns { groups, overflow, width }.
 */
export function fitRibbon(groups, budget) {
  const regular = groups.map((g) => g.commands.filter((c) => !c.keep));
  const keeps = groups.map((g) => g.commands.filter((c) => c.keep));
  let best = null;
  const choose = (i, counts) => {
    if (i === groups.length) return evaluate(counts);
    for (let k = 0; k <= regular[i].length; k++) choose(i + 1, [...counts, k]);
  };
  const evaluate = (counts) => {
    const layout = [];
    for (let i = 0; i < groups.length; i++) {
      const commands = [...regular[i].slice(0, counts[i]), ...keeps[i]];
      const before = layout[layout.length - 1];
      if (counts[i] === 0 && keeps[i].length && before && before.commands.length + keeps[i].length <= 6) {
        before.commands.push(...keeps[i]);
        if (before.labelWithNext) before.label = before.labelWithNext;
      }
      else if (commands.length) layout.push({ ...groups[i], commands });
    }
    if (layout.some((g) => g.commands.length > 6)) return;
    const width = layout.reduce((sum, g) => sum + groupWidth(g.label, g.commands), 0);
    if (width > budget) return;
    const score = counts.reduce((sum, k, i) => sum + regular[i].slice(0, k).reduce((a, c) => a + c.priority, 0), 0);
    if (!best || score > best.score || (score === best.score && width < best.width)) best = { score, width, layout, counts };
  };
  choose(0, []);
  if (!best) throw new Error(`ribbon does not fit in ${budget} px`);
  const overflow = groups.flatMap((g, i) => regular[i].slice(best.counts[i])).sort((a, b) => b.priority - a.priority);
  return { groups: best.layout, overflow, width: best.width };
}
