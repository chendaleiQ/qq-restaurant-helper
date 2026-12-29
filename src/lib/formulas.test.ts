import { describe, it, expect } from "vitest";
import {
  plans,
  upgrade,
  score,
  threshold,
  exchange,
  campaign,
  verdict,
  gain,
  compare,
  payback,
  dateKey,
  delta,
  average,
} from "./formulas";

describe("蓝钻组合", () => {
  const dp = plans();
  it.each([
    [1, 10],
    [15, 150],
    [16, 160],
    [20, 160],
    [21, 170],
    [34, 300],
    [35, 304],
    [40, 304],
    [60, 464],
    [74, 604],
    [75, 608],
    [100, 768],
    [400, 3040],
    [600, 4640],
  ])("%i 个最低 %i 钻", (n, cost) => expect(dp[n].cost).toBe(cost));
  it.each([
    [10, 10],
    [0, 0],
    [0, 10],
    [10, 0],
    [1, 1],
    [3, 7],
  ])("剩余 %i 周包 %i 日包与独立穷举一致", (w, d) => {
    const result = plans(w, d);
    for (let n = 1; n <= 600; n++) {
      let min = n * 10;
      for (let i = 0; i <= w; i++)
        for (let j = 0; j <= d; j++)
          min = Math.min(
            min,
            304 * i + 160 * j + 10 * Math.max(0, n - 40 * i - 20 * j),
          );
      const p = result[n];
      expect(p.cost).toBe(min);
      expect(p.week * 40 + p.day * 20 + p.single).toBe(n + p.surplus);
      expect(p.week <= w && p.day <= d).toBe(true);
    }
  });
  it("拐点提示与同价偏好", () => {
    expect(upgrade(dp, 34)).toEqual({ extra: 4, total: 40, kind: "周包" });
    expect(upgrade(dp, 15)).toEqual({ extra: 10, total: 20, kind: "日包" });
    expect(dp[16].single).toBe(16);
    expect(upgrade(dp, 16)?.extra).toBe(0);
    expect(upgrade(plans(0, 0), 34)).toBeUndefined();
  });
});
it("两组苏菜", () => {
  const gold = compare(10, 32),
    xp = compare(100, 113);
  expect([gold.growth, xp.growth, gold.ratio, xp.ratio?.toFixed(2)]).toEqual([
    220,
    13,
    31.25,
    "88.50",
  ]);
  expect(compare(22, 32).growth?.toFixed(2)).toBe("45.45");
  expect(compare(108, 113).growth?.toFixed(2)).toBe("4.63");
  expect(payback(10, 32, 221, 10).units).toBe(11);
  expect(payback(10, 32, 221, 10).net).toBeCloseTo(9.9);
  expect(payback(32, 10, 100, 0).units).toBeNull();
});
it("开业绕过 25 级", () => {
  expect(score(210, true, true, false)).toEqual({
    total: 250,
    spare: 10,
    gap: 0,
    skip: true,
  });
  expect(score(200, true, true, false).skip).toBe(true);
  expect(score(190, true, true, true).skip).toBe(false);
  expect(score(210, true, false, false).gap).toBe(10);
});
it("每千经验", () => {
  expect(verdict(100, 76, 1000)).toEqual({
    good: true,
    target: 1000,
    smallCost: 76,
    largeCost: 76,
  });
  expect(verdict(100, 76, 999)?.good).toBe(false);
  expect(verdict(0, 76, 999)).toBeNull();
});
it("绿券兑换与爆单计划", () => {
  expect(threshold.toFixed(3)).toBe("0.905");
  expect(campaign(1700, 360)).toEqual({ count: 200, unit: 1.8 });
  expect(campaign(1700, 600, 5)).toEqual({ count: 50, unit: 12 });
  expect(exchange(83)).toBe(0);
  expect(campaign(84, 360, 0).unit).toBeNull();
});
it("增益", () => expect(gain(20, 10)).toEqual({ product: 32, sum: 30 }));
it("库存与均值", () => {
  const r = delta([10, 9, 10, 8, 20, 45, 999, 1110]);
  expect(r).toEqual({ main: 1, side: 2, q: 3, G: 25, E: 111 });
  expect(average([r, { ...r, q: 1 }]).q).toBe(2);
});
it("本地日期", () => expect(dateKey(new Date(2027, 0, 1))).toBe("2027-01-01"));
