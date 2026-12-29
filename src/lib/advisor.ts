import type { Dish, State, UserAccountProfile } from "../state";
import { compare, exchange, payback, plans, score } from "./formulas";
type Lab = Pick<State, "samples" | "cap" | "effect" | "E" | "q" | "G">;
type Today = Pick<
  State,
  | "regular"
  | "major"
  | "official"
  | "weeks"
  | "daysLeft"
  | "n"
  | "tier"
  | "limit"
  | "limited"
  | "tickets"
  | "value"
  | "cost"
  | "target"
>;
export type Advice = {
  rank: number;
  title: string;
  detail: string;
  action: "档案" | "积分" | "实测" | "精算" | "菜谱";
  pair?: [string, string];
};
const pct = (x: number | null) =>
  x === null ? "待补" : Number(x.toFixed(2)) + "%";
function switchDish(
  p: UserAccountProfile,
  dishes: Dish[],
  t: Today,
): Advice | undefined {
  const matched = dishes.filter(
    (d) => d.name === p.main && d.category === "主菜",
  );
  const a =
    matched.length === 1
      ? matched[0]
      : matched.find((d) => p.cuisine === d.cuisine);
  if (!a) return;
  const choices = dishes
    .filter(
      (d) =>
        d.category === a.category &&
        d.cuisine === a.cuisine &&
        d.id !== a.id &&
        (p.level === null || d.level === null || d.level <= p.level),
    )
    .map((b) => {
      const gold = compare(a.profit, b.profit),
        xp = a.xp !== null && b.xp !== null ? compare(a.xp, b.xp) : null;
      const profit = gold.growth ?? gold.diff,
        experience = xp?.growth ?? xp?.diff;
      const gain =
        p.goal === "赚钱"
          ? profit
          : p.goal === "冲级"
            ? experience
            : experience == null
              ? null
              : (experience + profit) / 2;
      return { b, gold, xp, gain: gain ?? 0 };
    })
    .filter((x) => x.gain > 0)
    .sort(
      (x, y) =>
        Number(x.b.level === null) - Number(y.b.level === null) ||
        y.gain - x.gain,
    );
  if (!choices.length) return;
  const { b, gold, xp } = choices[0];
  const cost = b.studyCost ?? (t.target === b.id && t.cost ? t.cost : null);
  const units =
    cost === null ? null : payback(a.profit, b.profit, cost, 1).units;
  const funding =
    cost === null
      ? "补录学习成本后算回本"
      : cost === 0
        ? "无需学习费"
        : cost +
          " 金币" +
          (p.coins === null
            ? "，余额待填"
            : p.coins >= cost
              ? "，余额足够"
              : "，差 " + (cost - p.coins)) +
          (units ? "，同销量 " + units + " 份回本" : "，利润无法回本");
  return {
    rank: 81,
    title: a.name + " → " + b.name,
    action: "菜谱",
    pair: [a.id, b.id],
    detail:
      (b.level === null || p.level === null ? "先核对等级。" : "") +
      "利润增幅 " +
      pct(gold.growth) +
      "，经验增幅 " +
      pct(xp?.growth ?? null) +
      "。持平销量比分别为 " +
      pct(gold.ratio) +
      " / " +
      pct(xp?.ratio ?? null) +
      "。" +
      funding +
      "。",
  };
}
export function advise(
  profile: UserAccountProfile,
  dishes: Dish[],
  lab: Lab,
  today: Today,
  budgetTier: number,
  now: number,
): Advice[] {
  const p = profile,
    t = today,
    price = t.official.shopPricing;
  const result: Advice[] = [];
  const add = (
    rank: number,
    title: string,
    detail: string,
    action: Advice["action"],
  ) => result.push({ rank, title, detail, action });
  if (p.level === 1)
    add(
      100,
      "先升到 2 级",
      "餐槽 40 → 60，配餐槽 0 → 1，外卖订单 +1。先领免费外卖。",
      "档案",
    );
  else if (p.level === null || !p.main)
    add(
      90,
      "补齐餐厅现状",
      "填入等级、在售主菜这 2 项，按" + p.goal + "目标比较菜品。",
      "档案",
    );
  else {
    const swap = switchDish(p, dishes, t);
    if (swap) result.push(swap);
    else
      add(
        62,
        "核对在售主菜",
        "同系已录入 " +
          dishes.filter(
            (d) =>
              d.category === "主菜" && (!p.cuisine || p.cuisine === d.cuisine),
          ).length +
          " 道，暂无已知更优方案。补齐利润、经验与等级。",
        "菜谱",
      );
  }
  const limit = t.limited ? t.limit : Infinity;
  if (p.tickets !== null) {
    const n = exchange(p.tickets, limit, price.tickets10),
      gap = price.tickets10 - (p.tickets % price.tickets10),
      threshold = price.week40 / 4 / price.tickets10;
    add(
      n ? 84 : 60,
      n
        ? "可兑 " + n + " 个小外卖"
        : limit === 0
          ? "本期限购为 0"
          : "再攒 " + gap + " 绿券",
      p.tickets +
        " 券，每 " +
        price.tickets10 +
        " 券换 10 个。" +
        (n ? "下一组还差 " + gap + " 券。" : "") +
        "临界 " +
        threshold.toFixed(3) +
        " 钻/券，当前估值 " +
        t.value +
        (t.value === threshold
          ? "，等价。"
          : t.value < threshold
            ? "，绿券更省。"
            : "，周包更省。") +
        (t.limited ? "按本期限额。" : "先核对限购。"),
      "精算",
    );
  }
  const opening = score(t.regular, t.major[0], t.major[1], false);
  const events = t.official.events
    .map((e) => ({
      ...e,
      minutes: Math.ceil((Date.parse(e.end + "T23:59:59+08:00") - now) / 60000),
    }))
    .filter((e) => e.minutes > 0)
    .sort((a, b) => a.minutes - b.minutes);
  const next = events[0];
  const deadline = next
    ? next.name +
      "剩 " +
      (next.minutes < 60
        ? next.minutes + " 分钟"
        : Math.ceil(next.minutes / 60) + " 小时") +
      "。"
    : "";
  add(
    next?.minutes <= 1440 ? 96 : 67,
    opening.skip ? "无需冲 25 级" : "核对开业 240 分",
    deadline +
      "不计 25 级任务有 " +
      opening.total +
      " 分，" +
      (opening.skip ? "已够末档。" : "还差 " + opening.gap + " 分。"),
    "积分",
  );
  if (p.diamonds !== null) {
    const cost = plans(t.weeks, t.daysLeft, price)[t.n].cost;
    const near = [16, 35, 75].find((v) => Math.abs(v - t.n) <= 2);
    const campaign = events.some((e) => e.name === "爆单计划");
    const count = exchange(t.tickets, limit, price.tickets10);
    const tier = t.tier ? price.team : price.personal;
    add(
      budgetTier === 2 ? 88 : budgetTier === 1 ? 73 : 52,
      near ? "接近 " + near + " 个参考拐点" : "核对 " + t.n + " 个小外卖",
      "需 " +
        t.n +
        " 个，最低 " +
        cost +
        " 钻，余额 " +
        p.diamonds +
        (p.diamonds >= cost
          ? "，足够。"
          : "，差 " + (cost - p.diamonds) + " 钻。") +
        (campaign
          ? "爆单计划 " + tier + " 钻，预计兑 " + count + " 个，先核对限购。"
          : "") +
        (budgetTier === 0 ? "零氪先领免费份额。" : ""),
      "精算",
    );
  }
  const small = lab.samples.filter((x) => x.size === 0).length;
  if (!small && !lab.E && !lab.q && !lab.G)
    add(
      75,
      "测 1 次小外卖",
      "记录使用前后的主菜、配餐、金币和经验，算出消耗 q、经验 E、利润 G。",
      "实测",
    );
  else if (lab.cap === null)
    add(
      65,
      "核对 1 次兑换上限",
      price.tickets10 + " 券礼包是日限、周限还是不限？按账号页面记录。",
      "实测",
    );
  else if (!lab.effect && p.effect === "待测")
    add(
      65,
      "核验雇佣增益",
      "用同一道菜对照 2 次外卖，确认增益是否生效。",
      "实测",
    );
  else
    add(
      55,
      "复测 1 次小外卖",
      "已有 " + small + " 次样本，保持菜品和雇佣条件一致再比较均值。",
      "实测",
    );
  return result.sort((a, b) => b.rank - a.rank).slice(0, 5);
}
