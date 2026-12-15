// Member 1 · Farhan — the machine-learning maths. Pure functions (no database), unit-tested in rules.test.ts.
// Three small, readable models instead of a black box:
//   1. Spending forecast — ridge (linear) regression: how this month and next month compare with your 3-month average.
//   2. Overspend risk     — logistic regression: the chance a month ends with spending above income.
//   3. Households like you — k-nearest neighbours: the 40 most similar households in the dataset.
// Statistics use plain numbers in taka; the service turns results back into paisa for display.
import { FESTIVALS } from "./dataset";

/** One complete month of a household's money, in taka. `spent` = needs + wants + loan installments. */
export type MonthRow = { month: string; income: number; spent: number };

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const isEid = (month: string) => FESTIVALS[month] === "EID_FITR" || FESTIVALS[month] === "EID_ADHA";

/** "2026-10" + 2 → "2026-12". */
export function addMonthKey(month: string, n: number) {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

// ── 1. Spending forecast (ridge regression) ──

export const FORECAST_FEATURES = ["momentum", "trend", "incomeChange", "eidFitr", "eidAdha", "eidInAverage"] as const;
export const FORECAST_LABELS: Record<(typeof FORECAST_FEATURES)[number], string> = {
  momentum: "Your last month compared with your average",
  trend: "Your spending trend over six months",
  incomeChange: "Your latest income compared with your average",
  eidFitr: "Eid-ul-Fitr falls in that month",
  eidAdha: "Eid-ul-Adha (Qurbani) falls in that month",
  eidInAverage: "An Eid month is inside your 3-month average",
};

/**
 * The forecast's inputs for a target month, from the complete months before it (oldest first, ≥ 3 needed).
 * Everything is a ratio, so a ৳20,000 household and a ৳2,00,000 household can share one model.
 */
export function forecastFeatures(rows: MonthRow[], target: string): { avg3: number; x: number[] } | null {
  if (rows.length < 3) return null;
  const last3 = rows.slice(-3);
  const avg3 = mean(last3.map((r) => r.spent));
  if (avg3 <= 0) return null;
  const prev3 = rows.slice(-6, -3);
  const income3 = mean(last3.map((r) => r.income));
  const x = [
    rows[rows.length - 1].spent / avg3 - 1,
    prev3.length === 3 ? (avg3 - mean(prev3.map((r) => r.spent))) / avg3 : 0,
    income3 > 0 ? rows[rows.length - 1].income / income3 - 1 : 0,
    FESTIVALS[target] === "EID_FITR" ? 1 : 0,
    FESTIVALS[target] === "EID_ADHA" ? 1 : 0,
    last3.filter((r) => isEid(r.month)).length,
  ];
  return { avg3, x };
}

export type Ridge = { features: readonly string[]; coef: number[]; intercept: number; lambda: number };

/** Solve A·w = b (Gaussian elimination with partial pivoting); A is small (one row per feature). */
export function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c || M[c][c] === 0) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => (row[i] === 0 ? 0 : row[n] / row[i]));
}

/**
 * Ridge regression: the straight-line fit y ≈ intercept + Σ coef·x that minimises squared error + λ·Σ coef².
 * λ keeps the weights small and stable. Closed form: (XᵀX + λI)·coef = Xᵀy on centred data.
 * Features are not rescaled, so each weight reads directly: "Eid-ul-Adha that month adds coef × 100%".
 */
export function fitRidge(X: number[][], y: number[], features: readonly string[], lambda = 1): Ridge {
  const d = features.length;
  const xMean = Array.from({ length: d }, (_, j) => mean(X.map((r) => r[j])));
  const yMean = mean(y);
  const A = Array.from({ length: d }, (_, i) => Array.from({ length: d }, (_, j) => (i === j ? lambda : 0)));
  const b = new Array(d).fill(0);
  X.forEach((row, n) => {
    const c = row.map((v, j) => v - xMean[j]);
    for (let i = 0; i < d; i++) {
      b[i] += c[i] * (y[n] - yMean);
      for (let j = 0; j < d; j++) A[i][j] += c[i] * c[j];
    }
  });
  const coef = solve(A, b);
  return { features, coef, intercept: yMean - coef.reduce((a, w, j) => a + w * xMean[j], 0), lambda };
}

/** A prediction with what each input added to it (the intercept is the usual month-to-month change). */
export function predictRidge(m: Ridge, x: number[]) {
  const parts = m.coef.map((w, j) => w * x[j]);
  return { value: m.intercept + parts.reduce((a, b) => a + b, 0), parts };
}

/** Training rows for one horizon (1 = next month, 2 = the month after) from every household's history. */
export function forecastSamples(households: MonthRow[][], horizon: number, minHistory = 6) {
  const X: number[][] = [];
  const y: number[] = [];
  const avg: number[] = [];
  const actual: number[] = [];
  const last: number[] = [];
  for (const rows of households) {
    for (let t = minHistory - 1; t + horizon < rows.length; t++) {
      const target = rows[t + horizon];
      const f = forecastFeatures(rows.slice(0, t + 1), target.month);
      if (!f) continue;
      X.push(f.x);
      y.push(Math.min(3, target.spent / f.avg3 - 1)); // cap rare extreme months so one shock can't bend the line
      avg.push(f.avg3);
      actual.push(target.spent);
      last.push(rows[t].spent);
    }
  }
  return { X, y, avg, actual, last };
}

/** Mean absolute percentage error: on average, how far the forecasts were from what really happened. */
export function mape(predicted: number[], actual: number[]) {
  const errs = actual.map((a, i) => (a > 0 ? Math.abs(predicted[i] - a) / a : 0));
  return Math.round(mean(errs) * 1000) / 10;
}

// ── 2. Overspend risk (logistic regression) ──

export const RISK_FEATURES = ["savingsRate", "incomeVariation", "loanShare", "eidMonth", "momentum", "dependants"] as const;
export const RISK_LABELS: Record<(typeof RISK_FEATURES)[number], string> = {
  savingsRate: "How much of your income you kept over the last 3 months",
  incomeVariation: "How much your income moves from month to month",
  loanShare: "Loan installments as a share of income",
  eidMonth: "An Eid falls in that month",
  momentum: "Your last month compared with your average",
  dependants: "People who depend on your income",
};

/** The risk model's inputs before a target month (≥ 3 complete months needed). */
export function riskFeatures(rows: MonthRow[], target: string, dependants: number, loanInstallment: number): number[] | null {
  if (rows.length < 3) return null;
  const last3 = rows.slice(-3);
  const income3 = mean(last3.map((r) => r.income));
  const spent3 = mean(last3.map((r) => r.spent));
  if (income3 <= 0 || spent3 <= 0) return null;
  const incomes = rows.slice(-6).map((r) => r.income);
  const m = mean(incomes);
  const sd = Math.sqrt(mean(incomes.map((v) => (v - m) ** 2)));
  return [1 - spent3 / income3, m > 0 ? sd / m : 0, loanInstallment / income3, isEid(target) ? 1 : 0, rows[rows.length - 1].spent / spent3 - 1, dependants];
}

export type Logistic = { features: readonly string[]; mean: number[]; scale: number[]; coef: number[]; intercept: number };

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/**
 * Logistic regression by gradient descent: p = 1 / (1 + e^−(b + Σ w·z)), where z are the inputs rescaled to
 * mean 0 and spread 1 (so one learning rate suits them all). Each step moves the weights against the error.
 */
export function fitLogistic(X: number[][], y: number[], features: readonly string[], epochs = 400, rate = 0.5, l2 = 1e-3): Logistic {
  const d = features.length;
  const mu = Array.from({ length: d }, (_, j) => mean(X.map((r) => r[j])));
  const scale = Array.from({ length: d }, (_, j) => Math.sqrt(mean(X.map((r) => (r[j] - mu[j]) ** 2))) || 1);
  const Z = X.map((r) => r.map((v, j) => (v - mu[j]) / scale[j]));
  const w = new Array(d).fill(0);
  let b = 0;
  for (let e = 0; e < epochs; e++) {
    const gw = new Array(d).fill(0);
    let gb = 0;
    Z.forEach((z, n) => {
      const err = sigmoid(b + z.reduce((a, v, j) => a + w[j] * v, 0)) - y[n];
      gb += err;
      for (let j = 0; j < d; j++) gw[j] += err * z[j];
    });
    b -= (rate * gb) / Z.length;
    for (let j = 0; j < d; j++) w[j] -= rate * (gw[j] / Z.length + l2 * w[j]);
  }
  return { features, mean: mu, scale, coef: w, intercept: b };
}

/** The probability, and how much each input pushed it up or down (in log-odds, compared with an average household). */
export function predictLogistic(m: Logistic, x: number[]) {
  const parts = m.coef.map((w, j) => (w * (x[j] - m.mean[j])) / m.scale[j]);
  return { p: sigmoid(m.intercept + parts.reduce((a, b) => a + b, 0)), parts };
}

/** Training rows for the risk model: label 1 = the next month's spending was above its income. */
export function riskSamples(households: { rows: MonthRow[]; dependants: number; loan: number[] }[], minHistory = 6) {
  const X: number[][] = [];
  const y: number[] = [];
  for (const h of households) {
    for (let t = minHistory - 1; t + 1 < h.rows.length; t++) {
      const target = h.rows[t + 1];
      const x = riskFeatures(h.rows.slice(0, t + 1), target.month, h.dependants, h.loan[t]);
      if (!x) continue;
      X.push(x);
      y.push(target.spent > target.income ? 1 : 0);
    }
  }
  return { X, y };
}

/** Area under the ROC curve: the chance a real overspend month gets a higher score than a calm one (0.5 = guessing). */
export function auc(scores: number[], labels: number[]) {
  const order = scores.map((s, i) => ({ s, l: labels[i] })).sort((a, b) => a.s - b.s);
  // Rank every score (1 = lowest); equal scores share the average of their ranks.
  const ranks: number[] = [];
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1].s === order[i].s) j++;
    for (let k = i; k <= j; k++) ranks[k] = (i + j) / 2 + 1;
    i = j + 1;
  }
  const pos = order.filter((o) => o.l === 1).length;
  const neg = order.length - pos;
  if (!pos || !neg) return 0.5;
  const rankSum = order.reduce((a, o, i) => a + (o.l === 1 ? ranks[i] : 0), 0);
  return Math.round(((rankSum - (pos * (pos + 1)) / 2) / (pos * neg)) * 1000) / 1000;
}

// ── 3. Households like you (k-nearest neighbours) ──

export type PeerProfile = { avgIncome: number; members: number; dependants: number; area: string; incomeType: string };
export type PeerRow = PeerProfile & { essentialsPct: number; discretionaryPct: number; debtPct: number; savedPct: number };

/** Where a household sits: log income (a ৳10,000 gap matters more to poorer homes), size, area and income type. */
function peerVector(p: PeerProfile) {
  return [
    Math.log(Math.max(1000, p.avgIncome)), p.members, p.dependants,
    p.area === "Rural" ? 0 : 1, p.area === "Dhaka" ? 1 : 0,
    p.incomeType === "SALARY" ? 1 : 0, p.incomeType === "FREELANCE" ? 1 : 0, p.incomeType === "BUSINESS" ? 1 : 0, p.incomeType === "STUDENT" ? 1 : 0,
  ];
}

/**
 * The k most similar households (distance on inputs rescaled to spread 1, income counted double).
 * incomeWeight 0 matches on household and work only, for comparing income itself ("people in your position").
 */
export function nearestPeers<T extends PeerRow>(me: PeerProfile, rows: T[], k = 40, incomeWeight = 2): T[] {
  const vecs = rows.map(peerVector);
  const d = vecs[0]?.length ?? 0;
  const mu = Array.from({ length: d }, (_, j) => mean(vecs.map((v) => v[j])));
  const sd = Array.from({ length: d }, (_, j) => Math.sqrt(mean(vecs.map((v) => (v[j] - mu[j]) ** 2))) || 1);
  const weight = [incomeWeight, 1, 1, 1, 1, 1, 1, 1, 1];
  const mine = peerVector(me);
  const dist = (v: number[]) => Math.sqrt(v.reduce((a, x, j) => a + weight[j] * ((x - mine[j]) / sd[j]) ** 2, 0));
  return rows.map((r, i) => ({ r, d: dist(vecs[i]) })).sort((a, b) => a.d - b.d).slice(0, k).map((x) => x.r);
}

export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};

/** What share of the peers this value is above (0–100). */
export const percentileOf = (value: number, xs: number[]) => Math.round((xs.filter((v) => v < value).length / Math.max(1, xs.length)) * 100);
