// Remap locally hidden op indices when the op list is edited structurally.

export function remapAfterDelete(hidden: Set<number>,
                                 deleted: number[]): Set<number> {
  if (!hidden.size || !deleted.length) return new Set(hidden);
  const dead = new Set(deleted);
  const sorted = [...dead].sort((a, b) => a - b);
  const next = new Set<number>();
  for (const index of hidden) {
    if (dead.has(index)) continue;
    let shift = 0;
    for (const gone of sorted) {
      if (gone < index) shift++;
      else break;
    }
    next.add(index - shift);
  }
  return next;
}

export function remapAfterInsert(hidden: Set<number>,
                                 at: number): Set<number> {
  if (!hidden.size) return new Set(hidden);
  const next = new Set<number>();
  for (const index of hidden) next.add(index >= at ? index + 1 : index);
  return next;
}

export function remapAfterMove(hidden: Set<number>,
                               from: number, to: number): Set<number> {
  if (!hidden.size || from === to) return new Set(hidden);
  const next = new Set<number>();
  for (const index of hidden) {
    if (index === from) next.add(to);
    else if (from < to && index > from && index <= to) next.add(index - 1);
    else if (from > to && index >= to && index < from) next.add(index + 1);
    else next.add(index);
  }
  return next;
}
