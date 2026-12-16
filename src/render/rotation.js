// The four ways round a city can be looked at: turning map coordinates, and a piece's drawing, for
// a view's rotation.

// map coords -> view coords for a view rotation (vert: corner grid)
export function viewXY(N, rot, x, y, vert) {
  const last = vert ? N : N - 1;
  switch (rot & 3) {
    case 0:
      return [x, y];
    case 1:
      return [y, last - x];
    case 2:
      return [last - x, last - y];
    default:
      return [last - y, x];
  }
}

// which of a piece's four drawings to use: its own quarter-turn less the view's
export function spriteTurn(pieceRot, viewRot) {
  return (((pieceRot - viewRot) % 4) + 8) % 4;
}
