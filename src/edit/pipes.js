// Build mode's water pipes, which live underground and join by their own rules.
// docs/systems/WATER-NOTES.md describes them.  The work is done by the methods both networks under
// the ground share (./underground.js); these name them for the pipes.

// Methods of Editor (see ./editor.js).
export const pipeEditing = {
  // ----- water pipes -----
  // The water pipe under a tile, or null.
  pipeAt(x, y) {
    return this.lineAt(this.lines.pipe, x, y);
  },

  // a pump, tower or plant: part of the pipe network
  waterNode(x, y) {
    return this.lineNode(this.lines.pipe, x, y);
  },

  // The piece the game's tables give a pipe on a level tile, as id << 8 | turn (see lineRule).
  pipeRule(x, y, now) {
    return this.lineRule(this.lines.pipe, x, y, now);
  },

  // The pipe piece for one tile, as { id, rot, z }, or why nothing fits (see linePiece).
  pipePiece(x, y, now, axis) {
    return this.linePiece(this.lines.pipe, x, y, now, axis);
  },

  // Works out what laying pipe on `tiles` would do, or (removing) what taking the pipes off them
  // would (see planLine).
  planPipe(tiles, alongX, removing = false) {
    return this.planLine(this.lines.pipe, tiles, alongX, removing);
  },

  // planPipe() on the ground as it lies.
  planPipeOn(tiles, alongX, removing) {
    return this.planLineOn(this.lines.pipe, tiles, alongX, removing);
  },

  // Carries out a plan from planPipe(): writes its pipes into the city. Returns whether anything
  // changed.
  applyPipe(plan) {
    return this.applyLine(this.lines.pipe, plan);
  },

  // Lays pipe along the tiles.  Returns the plan; nothing changes unless plan.ok.
  layPipe(tiles, alongX) {
    return this.layLine(this.lines.pipe, tiles, alongX);
  },

  // the pipes beside these tiles join afresh, and any pipe on them goes: for when a water building
  // is put up or taken down
  rejoinPipes(tiles) {
    this.rejoinLine(this.lines.pipe, tiles);
  },

  // Taking up pipes costs the demolition price a tile; null when nothing is being charged.
  pipeBulldozeCost(tiles) {
    return this.priced ? this.lineCount(this.lines.pipe, tiles) * this.special('Demolish') : null;
  },

  // Takes up the pipes under these tiles and pays for it. Returns how many went (0 if there were
  // none or the city cannot pay).
  bulldozePipes(tiles) {
    return this.bulldozeUnder(tiles, this.lines.pipe).pipes;
  },
};
