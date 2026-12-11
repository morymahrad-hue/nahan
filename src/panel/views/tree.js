/* ============================================================================
 * Family tree — an interactive, beautiful map of the Moradpour family
 * ========================================================================== */
import { h, faNum, initials, truncate } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate } from '../../core/store.js';
import { ctx } from '../context.js';
import { pageHead, card, empty, avatar, toast, toastSuccess, field, textInput, select, modal } from '../ui.js';
import { RELATION_OPTIONS, ROLE_LABELS } from '../../config.js';

const GROUPS = [
  { id: 'elders', title: 'بزرگان خانواده', emoji: '🌳', match: /پدربزرگ|مادربزرگ/ },
  { id: 'parents', title: 'والدین', emoji: '🌿', match: /^پدر$|^مادر$/ },
  { id: 'uncles', title: 'عمو، دایی، عمه و خاله', emoji: '🏡', match: /عمو|دایی|عمه|خاله/ },
  { id: 'spouses', title: 'همسران', emoji: '💐', match: /همسر|همسر|عروس|داماد|^همسر$/ },
  { id: 'children', title: 'فرزندان', emoji: '🌱', match: /^پسر$|^دختر$/ },
  { id: 'cousins', title: 'پسرعمو، دخترعمو و پسرخاله‌ها', emoji: '🎈', match: /عمو|خاله/ },
  { id: 'grandkids', title: 'نوه‌ها', emoji: '⭐️', match: /نوه/ },
];

export function treeView() {
  const s = getState();
  const active = s.members.filter((m) => m.status === 'active');
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('شجره‌نامهٔ خانواده', `${faNum(active.length)} عضو فعال — نقشهٔ گرم خانوادهٔ مرادپور در یک نگاه.`, [
    h('button.btn.btn-ghost', { onclick: () => window.print() }, [icon('file', 15), 'چاپ']),
  ]));

  if (!active.length) {
    wrap.appendChild(empty({ emoji: '🌳', title: 'اعضایی برای نمایش نیست', text: 'با تأیید اعضا، شجره‌نامه خودکار ساخته می‌شود.' }));
    return wrap;
  }

  // root card
  const root = active.find((m) => /پدربزرگ|مادربزرگ/.test(m.relation || '')) || active[0];
  const rootCard = h('div.hero', { style: { textAlign: 'center', padding: '28px' } }, [
    h('div', { style: { fontSize: '42px', lineHeight: 1 } }, '🌳'),
    h('h2', { style: { marginTop: '8px' } }, root.name),
    h('p', { style: { margin: '0 auto' } }, `${root.relation || 'بنیان‌گذار'} • ${faNum(active.length)} نفر در کنار هم`),
  ]);
  wrap.appendChild(rootCard);

  // tree canvas
  const canvas = h('div.card');
  canvas.appendChild(h('div.card-head', [h('h3', [icon('layers', 17), 'نقشهٔ خانواده']), h('span.pill.brand', `${faNum(new Set(active.map((m) => m.relation).filter(Boolean)).size)} شاخه`)]));

  const tree = h('div.tree-canvas');
  const unassigned = new Set(active.map((m) => m.id));
  unassigned.delete(root.id);

  for (const g of GROUPS) {
    const nodes = active.filter((m) => m.id !== root.id && g.match.test(m.relation || '') && unassigned.has(m.id));
    if (!nodes.length) continue;
    nodes.forEach((n) => unassigned.delete(n.id));
    tree.appendChild(branchRow(g, nodes));
  }
  const rest = active.filter((m) => unassigned.has(m.id));
  if (rest.length) tree.appendChild(branchRow({ id: 'rest', title: 'اعضای دیگر', emoji: '🕊' }, rest));
  canvas.appendChild(tree);
  wrap.appendChild(canvas);

  // stats
  const relCount = {};
  for (const m of active) relCount[m.relation || 'نامشخص'] = (relCount[m.relation || 'نامشخص'] || 0) + 1;
  const topRels = Object.entries(relCount).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const stats = h('div.card', [
    h('div.card-head', [h('h3', [icon('heart', 17), 'شاخه‌های خانواده'])]),
    ...topRels.map(([rel, n]) => h('div.row.between', { style: { padding: '6px 0', borderBottom: '1px dashed var(--line)' } }, [
      h('span.small', rel), h('b.small', faNum(n)),
    ])),
  ]);
  wrap.appendChild(stats);
  return wrap;
}

function branchRow(group, nodes) {
  const row = h('div.tree-branch');
  const head = h('div.tree-head', [h('span.tree-emoji', group.emoji), h('b', group.title), h('span.pill.sm', faNum(nodes.length))]);
  const nodesWrap = h('div.tree-nodes');
  for (const m of nodes) {
    nodesWrap.appendChild(h('div.tree-node', [
      avatar(m.name, 'lg'),
      h('div.tree-name', m.name.split(' ')[0]),
      h('div.tree-role', m.relation || ROLE_LABELS[m.role] || ''),
      m.id === getState().secrets.ownerId ? h('span.pill.gold.sm', 'مالک') : null,
    ]));
  }
  row.append(head, nodesWrap);
  return row;
}
