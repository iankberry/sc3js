// The ground a planned line moves, held against how the game moves it (src/edit/grading.js): no
// corner moves under or beside anything built but the plain pieces of the network being laid
// (`kind`: the game moves those and fits them again; their tiles that were reshaped as runs of
// their own, the plan's `refit`, count with the line's tiles), with `dry` (a line on the ground) none of the
// line's own corners under the water moves (the easing beside it may move ground under the water),
// and a corner off the line's own tiles moves only where it was more than 4 from a corner next to
// it that moved, and ends within 4 of it, as the game eases the ground round what it moves
// (SIMDIRT.DLL 0x100076e0).
// land is the plan's [index into city.land, height] list; must(ok, what) throws.  Returns how many
// corners beside the line were eased.
export const checkMoved = (editor, tiles, landList, must, where = '', dry = true, kind = null) => {
  const city = editor.city;
  const N = city.N;
  const land = new Map(landList);
  const onLine = new Set();
  for (const [tx, ty] of tiles) {
    for (const [cx, cy] of [
      [tx, ty],
      [tx + 1, ty],
      [tx + 1, ty + 1],
      [tx, ty + 1],
    ]) {
      onLine.add(city.landIndex(cx, cy));
    }
  }
  let eased = 0;
  for (const [i, h] of land) {
    const cy = i % (N + 1);
    const cx = N - (i - cy) / (N + 1);
    editor.gradeOwn = kind;
    const held = editor.cornerHeld(cx, cy);
    editor.gradeOwn = null;
    must(!held, 'ground moved under something built' + where);
    if (onLine.has(i)) {
      must(!dry || city.land[i] >= city.waterAt(cx, cy), 'the bed under water was moved' + where);
      continue;
    }
    eased++;
    const near = easedFrom(city, land, onLine, i, h);
    must(near, 'ground moved away from the line further than easing it needs' + where);
  }
  return eased;
};

// Whether corner i (off the line, moved to h) is where the easing puts it: a corner next to it that
// moved or lies on the line (onLine, a set of indices into city.land) ends more than 4 from where
// i was and within 4 of h.  land maps index into city.land -> height after the plan.
export const easedFrom = (city, land, onLine, i, h) => {
  const N = city.N;
  const cy = i % (N + 1);
  const cx = N - (i - cy) / (N + 1);
  const after = (n) => (land.has(n) ? land.get(n) : city.land[n]);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx;
      const ny = cy + dy;
      if ((!dx && !dy) || nx < 0 || ny < 0 || nx > N || ny > N) {
        continue;
      }
      const n = city.landIndex(nx, ny);
      if (
        (land.has(n) || onLine.has(n)) &&
        Math.abs(after(n) - city.land[i]) > 4 &&
        Math.abs(after(n) - h) <= 4
      ) {
        return true;
      }
    }
  }
  return false;
};
