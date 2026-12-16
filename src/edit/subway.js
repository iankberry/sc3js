// Build mode's subway: tubes under the ground, laid in the underground view, with the Subway
// Station and the Subway to Rail Connection as the pieces where riders get on.
// docs/systems/SUBWAY-NOTES.md describes it.  The work is done by the methods both networks under the
// ground share (./underground.js); these name them for the subway.

// Methods of Editor (see ./editor.js).
export const subwayEditing = {
  // ----- the subway -----
  // The piece of subway under a tile, or null.
  subwayAt(x, y) {
    return this.lineAt(this.lines.subway, x, y);
  },

  // a subway station or a subway to rail connection: part of the subway
  subwayNode(x, y) {
    return this.lineNode(this.lines.subway, x, y);
  },

  // Whether a railway runs beside a tile, which is what lets riders change between it and the
  // subway at a Subway to Rail Connection there (sim/transport/traffic.js).
  railBeside(x, y) {
    return [
      [-1, 0],
      [0, -1],
      [1, 0],
      [0, 1],
    ].some(([dx, dy]) => {
      const piece = this.pieceAt(x + dx, y + dy);
      return !!piece && this.kindsOf(piece.id).includes('rail');
    });
  },

  // Works out what laying subway on `tiles` would do, or (removing) what taking it off them would
  // (see planLine).  A long straight run comes out two tracks wide (see widen).
  planSubway(tiles, alongX, removing = false) {
    return this.planLine(this.lines.subway, tiles, alongX, removing);
  },

  // Lays subway along the tiles.  Returns the plan; nothing changes unless plan.ok.
  laySubway(tiles, alongX) {
    return this.layLine(this.lines.subway, tiles, alongX);
  },

  // the tubes beside these tiles join afresh, and any tube on them goes: for when a station is put
  // up or taken down
  rejoinSubway(tiles) {
    this.rejoinLine(this.lines.subway, tiles);
  },

  // Takes up the subway under these tiles and pays for it. Returns how many tiles went (0 if there
  // were none or the city cannot pay).
  bulldozeSubway(tiles) {
    return this.bulldozeUnder(tiles, this.lines.subway).subway;
  },
};
