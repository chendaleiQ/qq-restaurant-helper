import { it, expect, vi } from "vitest";
import { initial, parse, bundled } from "../state";
import { advise } from "./advisor";
import { mergePublic } from "./official";
import { plans } from "./formulas";

vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
const now = Date.parse("2026-12-29T02:00Z");
function setup() {
  const s = initial();
  Object.assign(s.profile, {
    level: 7,
    main: "烫干丝",
    cuisine: "苏",
    coins: 200,
    diamonds: 301,
    tickets: 85,
  });
  return s;
}
function list(s = setup(), time = now) {
  return advise(s.profile, s.dishes, s, s, s.budget, time);
}
it("1 级最高优先，提醒不超过五项", () => {
  const s = setup();
  s.profile.level = 1;
  expect(list(s)[0].title).toContain("2 级");
  expect(list(s)).toHaveLength(5);
  expect(list(initial()).length).toBeGreaterThanOrEqual(3);
});
it("换菜量化增幅、持平销量与学习资金缺口", () => {
  const s = setup();
  s.cost = 221;
  const item = list(s).find((x) => x.pair)!;
  expect(item.pair).toEqual(["su0", "su3"]);
  for (const x of ["220%", "13%", "31.25%", "88.5%", "11 份", "差 21"])
    expect(item.detail).toContain(x);
});
it("按目标切换排序，排除未解锁菜", () => {
  const s = setup();
  s.dishes.push({
    ...s.dishes[0],
    id: "rich",
    name: "高利菜",
    profit: 50,
    xp: 10,
  });
  s.profile.goal = "赚钱";
  expect(list(s).find((x) => x.pair)?.pair?.[1]).toBe("rich");
  s.profile.goal = "冲级";
  s.profile.level = 5;
  expect(list(s).find((x) => x.pair)?.pair?.[1]).toBe("su2");
});
it("临界余额与限购", () => {
  const s = setup();
  s.profile.tickets = 83;
  expect(list(s).find((x) => x.detail.includes("0.905"))?.title).toContain(
    "1 绿券",
  );
  s.profile.tickets = 84;
  expect(list(s)[0].title).toContain("10 个");
  s.limited = true;
  s.limit = 0;
  expect(list(s).some((x) => x.title.includes("可兑"))).toBe(false);
});
it("冲榜按缺口和剩余包数计算，活动结束消除提醒", () => {
  const s = setup();
  s.budget = 2;
  expect(list(s)[0].title).toContain("35 个");
  expect(list(s)[0].detail).toContain("300 钻");
  s.weeks = 0;
  s.daysLeft = 0;
  const item = list(s, Date.parse("2027-02-01"))[0];
  expect(item.detail).toContain("差 39");
  expect(item.detail).not.toContain("爆单计划");
});
it("24 小时内优先核对倒计时，25 级分数不计入绕行", () => {
  const s = setup();
  s.major = [true, true, false];
  s.regular = 200;
  const first = list(s, Date.parse("2027-01-03T15:30Z"))[0];
  expect(first.title).toContain("无需");
  expect(first.detail).toContain("30 分钟");
  expect(list(s).find((x) => x.action === "实测")?.detail).toContain("消耗 q");
});
it("旧备份迁移、档案回读", () => {
  const s = setup();
  s.profile.updatedAt = now;
  s.until = now + 600000;
  expect(parse(JSON.stringify(s))).toEqual(s);
  const prior = parse(
    JSON.stringify({
      ...s,
      version: 1,
      profile: undefined,
      official: undefined,
      balance: 84,
    }),
  );
  expect(prior.profile.tickets).toBe(84);
  expect(prior.profile.level).toBeNull();
});
it("数据同步保护本地修改、自建菜与实验，异常数据拒绝写入", () => {
  const s = structuredClone(setup());
  s.dishes[0].profit = 555;
  s.note = "测试";
  s.dishes.push({ ...s.dishes[0], id: "user", name: "自建" });
  const fresh = structuredClone(bundled);
  fresh.dishes[1].profit = 22;
  fresh.shopPricing.day20 = 110;
  const result = mergePublic(s, fresh);
  const merged = { ...s, ...result.patch };
  expect(result.count).toBe(1);
  expect(merged.dishes[0].profit).toBe(555);
  expect(merged.note).toBe("测试");
  expect(merged.dishes.at(-1)?.name).toBe("自建");
  expect(plans(1, 1, merged.official.shopPricing)[20].cost).toBe(110);
  expect(() =>
    mergePublic(s, { ...fresh, events: [{ name: "x", end: "2027-02-31" }] }),
  ).toThrow();
});
