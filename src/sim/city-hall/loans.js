// The loans: money borrowed in steps of $5,000 and paid back month by month over ten years.  The
// rules are the game's own, read from SIMMISC.DLL (IssueBond 0x10009150, the month's payments in
// the budget's monthly turn 0x10008080), with the numbers of SC3BudgetLayer.ini [Bonds]
// (tuning.loans).  The loans themselves are the city's (City.loans), so they are saved with it.
// docs/ui/LOANS-NOTES.md says what was read.

// A loan is taken out in steps of this much.
export const LOAN_STEP = 5000;

// Methods of Sim (see ./sim.js).
export const borrowing = {
  // The city's loans, { list, year, months, borrowed } (City.loans), or null where its file keeps
  // none (no loan can be taken out then).
  loanBook() {
    return this.city.loans;
  },
  // The most that may be borrowed at once: the most loans times the largest (SIMMISC.DLL
  // 0x100092aa), $250,000.
  loanLimit() {
    const { most, top } = this.tuning.loans;
    return most * top;
  },
  // What is borrowed now.
  borrowed() {
    const book = this.loanBook();
    return book ? book.borrowed : 0;
  },
  // Whether another loan may be taken out: what the Loans window asks before it offers one
  // (SIMMISC.DLL 0x10025ed6): less borrowed than the limit and fewer loans than the most.
  mayBorrow() {
    const book = this.loanBook();
    return !!book && book.borrowed < this.loanLimit() && book.list.length < this.tuning.loans.most;
  },
  // Takes out a loan of `amount` (rounded down to a step of $5,000), as the game's IssueBond does:
  // refused with the most loans out already, for nothing, for more than the largest loan, or where
  // it would take what is borrowed over the limit.  The money goes into the funds at once.  Returns
  // the loan, or null where it was refused.
  issueLoan(amount) {
    const book = this.loanBook();
    const { most, top, perThousand, years } = this.tuning.loans;
    if (!book || book.list.length >= most) {
      return null;
    }
    const sum = Math.floor(amount / LOAN_STEP) * LOAN_STEP;
    if (sum <= 0 || sum > top || book.borrowed + sum > this.loanLimit()) {
      return null;
    }
    const monthly = Math.floor((perThousand * sum) / 1000);
    const total = monthly * years * 12;
    const loan = {
      month: this.date.m,
      year: this.date.y + years,
      amount: sum,
      total,
      owed: total,
      paid: 0,
      monthly,
    };
    book.list.push(loan);
    book.borrowed += sum;
    if (this.city.funds !== null) {
      this.city.funds = this.city.funds + sum;
    }
    return loan;
  },
  // What the loans cost in a month: each one's monthly payment.
  loanPayments() {
    const book = this.loanBook();
    return book ? book.list.reduce((sum, loan) => sum + loan.monthly, 0) : 0;
  },
  // The month's payments, at the turn of the month (`ended` is the month just ended, 1 to 12, and
  // its year).  Each loan pays its monthly sum off what it owes; what all of them pay goes into the
  // year's books and the record's sum for that month.  A loan is done when nothing is owed, or in
  // the year it matures once the month index of the month just ended (0 to 11) is the month it was
  // taken out in (1 to 12: the game compares the two as they are).  As in the game's loop, the loan
  // after one that is done is passed over that month (it pays nothing then).  Returns the
  // payments.
  loanMonth(ended) {
    const book = this.loanBook();
    if (!book) {
      return 0;
    }
    const index = ended.m - 1;
    let paid = 0;
    for (let k = 0; k < book.list.length; k++) {
      const loan = book.list[k];
      paid += loan.monthly;
      loan.owed -= loan.monthly;
      loan.paid += loan.monthly;
      if (loan.owed === 0 || (loan.month === index && loan.year === ended.y)) {
        book.borrowed -= loan.amount;
        book.list.splice(k, 1);
      }
    }
    book.year += paid;
    book.months[index] = paid;
    return paid;
  },
  // The year's end: the record's sum of the year starts again (the game's December turn).
  loanYear() {
    const book = this.loanBook();
    if (book) {
      book.year = 0;
    }
  },
};
