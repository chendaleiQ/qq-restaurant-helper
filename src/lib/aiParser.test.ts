import { it, expect, vi } from "vitest";
import { initial } from "../state";
import { applyScan, parseScan } from "./aiParser";
vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
it("清洗代码块、千分位、百分比与苏菜，不信任额外字段", () => {
  const raw = {
    profile: {
      goal: "赚钱",
      speed: "12.5%",
      tickets: "1,284",
      level: 0,
      diamonds: -1,
      coins: null,
      effect: false,
    },
    dishes: [
      {
        name: "三丁包",
        cuisine: "苏菜",
        category: "主菜",
        profit: "32",
        xp: null,
        id: "bogus",
      },
    ],
    uncertain: ["等级缺失"],
  };
  const r = parseScan("```json\n" + JSON.stringify(raw) + "\n```");
  expect(r.profile).toEqual({ speed: 12.5, tickets: 1284, effect: "否" });
  expect(r.dishes).toEqual([
    { name: "三丁包", cuisine: "苏", category: "主菜", profit: 32 },
  ]);
  expect(r.uncertain).toContain("等级缺失");
});
it("旧菜只覆盖识别到的字段，无档案时不改时间", () => {
  const s = initial();
  const next = applyScan(s, {}, [{ name: "三丁包", profit: 40 }], 123);
  expect(next.profile).toBeUndefined();
  expect(next.dishes?.[3]).toEqual({ ...s.dishes[3], profit: 40 });
  expect(s.dishes[3].profit).toBe(32);
});
it("新菜需要完整关键信息，拒绝重复与无效输出", () => {
  const s = initial();
  expect(() => applyScan(s, {}, [{ name: "新菜" }], 0)).toThrow();
  expect(() =>
    applyScan(s, {}, [{ name: "三丁包" }, { name: "三丁包" }], 0),
  ).toThrow();
  expect(() => parseScan("无可用结果")).toThrow();
  const next = applyScan(
    s,
    { tickets: 0 },
    [{ name: "新菜", profit: 2, cuisine: "苏", category: "配餐" }],
    10,
  );
  expect(next.profile).toMatchObject({ tickets: 0, updatedAt: 10 });
  expect(next.dishes?.[0].xp).toBeNull();
});
