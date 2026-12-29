export type Plan = {
  week: number;
  day: number;
  single: number;
  cost: number;
  surplus: number;
};
// dp[n] covers at least n items. Descending iteration uses each pack at most once.
const standard = { single: 10, week40: 304, day20: 160, tickets10: 84 };
export function plans(weeks = 10, days = 10, pricing = standard): Plan[] {
  const dp = Array.from({ length: 601 }, (_, single) => ({
    week: 0,
    day: 0,
    single,
    cost: single * pricing.single,
    surplus: 0,
  }));
  for (const [kind, count, size, price] of [
    ["week", weeks, 40, pricing.week40],
    ["day", days, 20, pricing.day20],
  ] as const) {
    for (let k = 0; k < count; k++)
      for (let i = 600; i > 0; i--) {
        const prev = dp[Math.max(0, i - size)],
          cost = prev.cost + price,
          surplus = prev.surplus + Math.max(0, size - i);
        if (
          cost < dp[i].cost ||
          (cost === dp[i].cost && surplus < dp[i].surplus)
        )
          dp[i] = { ...prev, [kind]: prev[kind] + 1, cost, surplus };
      }
  }
  return dp;
}
export function upgrade(dp: Plan[], n: number, single = 10) {
  const p = dp[n];
  if (p.surplus) return;
  for (let i = n + 1; i <= Math.min(n + 20, 600); i++) {
    const q = dp[i];
    if (q.cost - p.cost > single) return;
    if (q.week > p.week || q.day > p.day)
      return {
        extra: q.cost - p.cost,
        total: i + q.surplus,
        kind: q.week > p.week ? "周包" : "日包",
      };
  }
}
export function score(
  regular: number,
  staff: boolean,
  menu: boolean,
  level: boolean,
) {
  const other = regular + 20 * (+staff + +menu),
    total = other + 20 * +level;
  return {
    total,
    gap: Math.max(240 - total, 0),
    spare: Math.max(total - 240, 0),
    skip: other >= 240,
  };
}
export const threshold = 76 / 84;
export function exchange(tickets: number, limit = Infinity, tickets10 = 84) {
  return Math.min(Math.floor(tickets / tickets10), limit) * 10;
}
export function campaign(
  tickets: number,
  cost: number,
  limit = Infinity,
  tickets10 = 84,
) {
  const count = exchange(tickets, limit, tickets10);
  return { count, unit: count ? cost / count : null };
}
export function verdict(small: number, price: number, xp: number, unit = 7.6) {
  if (!small || !price || !xp) return null;
  const target = (price * small) / unit;
  return {
    target,
    good: xp * Math.round(unit * 40) >= price * small * 40,
    smallCost: (unit * 1000) / small,
    largeCost: (1000 * price) / xp,
  };
}
export function gain(s: number, e: number) {
  return { product: s + e + (s * e) / 100, sum: s + e };
}
export function compare(a: number, b: number) {
  return {
    diff: b - a,
    growth: a ? ((b - a) * 100) / a : null,
    ratio: b ? (a * 100) / b : null,
  };
}
export function payback(a: number, b: number, cost: number, sales: number) {
  return {
    units: cost && b > a ? Math.ceil(cost / (b - a)) : null,
    net: sales ? b - cost / sales : null,
  };
}
export function dateKey(now: Date) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}
export function delta(values: number[]) {
  const [main, side, coins, xp] = [0, 2, 4, 6].map(
    (i) => values[i + 1] - values[i],
  );
  return { main: -main, side: -side, q: -main - side, E: xp, G: coins };
}
export function average(samples: ReturnType<typeof delta>[]) {
  const mean = (key: keyof ReturnType<typeof delta>) =>
    samples.reduce((sum, r) => sum + r[key], 0) / samples.length;
  return { q: mean("q"), G: mean("G"), E: mean("E") };
}
