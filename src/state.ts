import { z } from "zod";
import { createContext, useContext } from "react";
export const key = "qq-restaurant-helper:v1";
export const cuisines = [
  "川",
  "鲁",
  "粤",
  "湘",
  "闽",
  "苏",
  "浙",
  "徽",
] as const;
export const sizes = ["小", "中", "大"] as const;
const num = z.number().min(0).max(1e12),
  int = num.int(),
  idx = int.max(2),
  count = int.max(10);
const list = (n: number) => z.array(int.nullable()).length(n);
const dish = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(30),
  cuisine: z.enum(cuisines),
  category: z.enum(["主菜", "配餐"]),
  profit: int,
  level: int.min(1).nullable(),
  xp: int.nullable(),
});
export type Dish = z.infer<typeof dish>;
export const defaults: Dish[] = [
  "烫干丝",
  "扬州酱萝卜",
  "桂花糖藕",
  "三丁包",
  "翡翠烧卖",
  "千层油糕",
].map((name, i) => ({
  id: "su" + i,
  name,
  cuisine: "苏",
  category: "主菜",
  profit: [10, 13, 22, 32, 42, 53][i],
  level: [1, 3, 5, 7][i] ?? null,
  xp: [100, 104, 108, 113][i] ?? null,
}));
const schema = z.object({
  version: z.literal(1),
  dark: z.boolean(),
  budget: idx,
  days: z.record(
    z.string().regex(/^\d{4}-\d\d-\d\d$/),
    z.array(z.boolean()).length(7),
  ),
  mail: z.boolean(),
  first: z.boolean(),
  regular: int.max(210),
  major: z.array(z.boolean()).length(3),
  n: int.min(1).max(600),
  weeks: count,
  daysLeft: count,
  balance: int,
  value: num,
  tier: int.max(1),
  tickets: int,
  limited: z.boolean(),
  limit: int,
  period: idx,
  E: num,
  G: z.number(),
  q: z.number().min(0).max(2e12),
  prices: z.array(num).length(2),
  experiences: z.array(num).length(2),
  dishes: z
    .array(dish)
    .refine((v) => new Set(v.map((d) => d.id)).size === v.length),
  cuisine: int.max(8),
  category: idx,
  base: z.string(),
  target: z.string(),
  cost: int,
  sales: int,
  size: idx,
  inputs: list(8),
  samples: z.array(z.object({ size: idx, values: z.array(int).length(8) })),
  side: z.array(idx).length(3),
  note: z.string().max(2000),
  until: int,
  remaining: int.max(600),
  layout: list(4),
  loss: list(3),
  minutes: z.array(int.min(1)).length(3),
  cap: idx.nullable(),
  capCount: int,
  speed: num,
  exp: num,
  effect: idx,
});
export type State = z.infer<typeof schema>;
export function initial(): State {
  return {
    version: 1,
    dark: window.matchMedia("(prefers-color-scheme: dark)").matches,
    budget: 0,
    days: {},
    mail: false,
    first: false,
    regular: 210,
    major: [false, false, false],
    n: 34,
    weeks: 10,
    daysLeft: 10,
    balance: 0,
    value: 0.9,
    tier: 0,
    tickets: 1700,
    limited: false,
    limit: 0,
    period: 0,
    E: 0,
    G: 0,
    q: 0,
    prices: [0, 0],
    experiences: [0, 0],
    dishes: defaults,
    cuisine: 0,
    category: 0,
    base: "su0",
    target: "su3",
    cost: 0,
    sales: 100,
    size: 0,
    inputs: Array(8).fill(null),
    samples: [],
    side: [0, 0, 0],
    note: "",
    until: 0,
    remaining: 600,
    layout: Array(4).fill(null),
    loss: Array(3).fill(null),
    minutes: [15, 15, 60],
    cap: null,
    capCount: 0,
    speed: 0,
    exp: 0,
    effect: 0,
  };
}
export function parse(raw: string) {
  return schema.parse(JSON.parse(raw));
}
export function load() {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return parse(raw);
  } catch {
    return null;
  }
  return initial();
}
export const Store = createContext<{
  s: State;
  patch: (data: Partial<State>) => void;
  toast: (msg: string) => void;
  now: number;
}>(null!);
export const useApp = () => useContext(Store);
export function replace<T>(list: T[], index: number, value: T) {
  return list.map((x, i) => (i === index ? value : x));
}
