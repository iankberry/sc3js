// The sums of money the budget's record keeps (SIMMISC.DLL's budget, saved at 0x10007519 and read
// back as the city opens): for each row of the Budget window the twelve months of the last year,
// by the month (January first), and the year so far; for each department also this month's cost.
// The port reads them so that a city just opened shows the year so far it was saved with
// (sim/sim.js seeds its books from them), and writes them back as the simulation keeps them.
//
// Where they are, counted from the funds (city.fundsAt; every figure an 8-byte whole number):
// - each kind of zone's tax (city.taxRateAt): after its valve and its rate, the twelve months
//   (+0x8c in the budget object) and the year (+0xec);
// - each department (city.fundingAt): after its number and its funding, this month's cost (+0x28,
//   the year's estimate takes it for each month left, 0x10008f35), the twelve months and the year
//   (+0x90);
// - after the departments, the ordinances: what they cost this year (+0x2c4), what they bring in
//   (+0x32c), then each month's pair (+0x264, +0x2cc);
// - the loans (city.loans: their year and months are kept there);
// - after the loans, the disaster relief: the year (+0x394) and the months (+0x334);
// - an object of 132 bytes (+0x44's own, not read here);
// - the transit fares: the year (+0x3fc) and the months (+0x39c);
// - the year of the neighbour deals' cost (+0x464), of their income (+0x4cc) and of the business
//   deals (+0x544), then each month's three (+0x404, +0x46c, +0x4e4), then one more figure (+0x4d4,
//   added to the deals' cost in the year's estimate, 0x10008e11; 0 in every saved city).
// The Budget's sums say which is which: the year so far of income (0x10008a3e) adds the fares, the
// ordinances, the deals' income, the business deals, the taxes and the relief; of expense
// (0x10008ced) the departments, the ordinances, the deals' cost and the loans.

const SUM_KINDS = ['r', 'c', 'i'];
// the departments in the record's order (city.js FUNDED, sim/services/services.js DEPARTMENTS)
const SUM_DEPTS = ['education', 'health', 'fire', 'roads', 'police', 'transit'];
// what follows the loans before the fares: the relief (8 + 96) and the object of 132 bytes
const SUMS_FARES_AT = 104 + 132;

const i64 = (view, at) => view.getUint32(at, true) + view.getInt32(at + 4, true) * 2 ** 32;
const setI64 = (view, at, value) => {
  const v = Math.round(value) || 0;
  view.setUint32(at, v >>> 0, true);
  view.setInt32(at + 4, Math.floor(v / 2 ** 32), true);
};
// a row: its twelve months at `months` (8 bytes apart, or `step`) and its year at `year`
const sumsRow = (months, year, step = 8) => ({ months, year, step });

// Where every sum is, or null for a file whose budget's record is not whole (a starter town keeps
// one; a file with no funds none).
function placesOf(city) {
  if (city.fundsAt < 0 || city.fundingAt(SUM_DEPTS.length - 1) < 0 || !city.loans) {
    return null;
  }
  const places = { tax: {}, spend: {}, now: {} };
  SUM_KINDS.forEach((kind) => {
    const at = city.taxRateAt(kind) + 1;
    places.tax[kind] = sumsRow(at, at + 96);
  });
  SUM_DEPTS.forEach((dept, k) => {
    const at = city.fundingAt(k) + 1;
    places.now[dept] = at;
    places.spend[dept] = sumsRow(at + 8, at + 104);
  });
  const ord = city.fundingAt(SUM_DEPTS.length - 1) + 1 + 112;
  places.ordinanceCost = sumsRow(ord + 16, ord, 16);
  places.ordinanceIncome = sumsRow(ord + 24, ord + 8, 16);
  const after = city.loansSpan[1];
  places.relief = sumsRow(after + 8, after);
  const fares = after + SUMS_FARES_AT;
  places.fares = sumsRow(fares + 8, fares);
  places.dealsCost = sumsRow(fares + 128, fares + 104, 24);
  places.dealsIncome = sumsRow(fares + 136, fares + 112, 24);
  places.business = sumsRow(fares + 144, fares + 120, 24);
  places.dealsDue = fares + 416;
  return fares + 424 <= city.raw.length ? places : null;
}

// The sums as the file keeps them: { tax: { r, c, i }, spend: { [dept] }, ordinanceCost,
// ordinanceIncome, relief, fares, dealsCost, dealsIncome, business } each { months: [12], year },
// and now: { [dept] } this month's cost of each department; with `places` for writing them back.
// Null where the file keeps no whole record.
export function readBudgetSums(city) {
  const places = placesOf(city);
  if (!places) {
    return null;
  }
  const view = city.view;
  const read = (p) => ({
    months: Array.from({ length: 12 }, (_, m) => i64(view, p.months + m * p.step)),
    year: i64(view, p.year),
  });
  const sums = { places, tax: {}, spend: {}, now: {} };
  SUM_KINDS.forEach((kind) => {
    sums.tax[kind] = read(places.tax[kind]);
  });
  SUM_DEPTS.forEach((dept) => {
    sums.spend[dept] = read(places.spend[dept]);
    sums.now[dept] = i64(view, places.now[dept]);
  });
  for (const key of [
    'ordinanceCost',
    'ordinanceIncome',
    'relief',
    'fares',
    'dealsCost',
    'dealsIncome',
    'business',
  ]) {
    sums[key] = read(places[key]);
  }
  return sums;
}

// Writes `sums` back over the bytes they were read from.
export function writeBudgetSums(city, sums) {
  const { places } = sums;
  const view = city.view;
  const write = (p, figures) => {
    figures.months.forEach((value, m) => setI64(view, p.months + m * p.step, value));
    setI64(view, p.year, figures.year);
  };
  SUM_KINDS.forEach((kind) => write(places.tax[kind], sums.tax[kind]));
  SUM_DEPTS.forEach((dept) => {
    write(places.spend[dept], sums.spend[dept]);
    setI64(view, places.now[dept], sums.now[dept]);
  });
  for (const key of [
    'ordinanceCost',
    'ordinanceIncome',
    'relief',
    'fares',
    'dealsCost',
    'dealsIncome',
    'business',
  ]) {
    write(places[key], sums[key]);
  }
}
