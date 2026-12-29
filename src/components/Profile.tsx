import { useMemo, useState } from "react";
import { ScanLine, Store, Compass, ChevronRight } from "lucide-react";
import {
  cuisines,
  useApp,
  profileSchema,
  type UserAccountProfile,
} from "../state";
import { Sheet, Stats, Field } from "../ui";
import { advise, type Advice } from "../lib/advisor";
export const labels = {
  level: "餐厅等级",
  cuisine: "主菜系",
  goal: "经营目标",
  coins: "餐厅金币",
  tickets: "绿券余额",
  diamonds: "蓝钻余额",
  main: "在售主菜",
  mainStock: "主菜库存",
  side: "在售配餐",
  sideStock: "配餐库存",
  small: "小外卖",
  medium: "中外卖",
  large: "大外卖",
  speed: "今日速度增益 %",
  exp: "今日经验增益 %",
  effect: "增益适用外卖",
};
export type AccountKey = keyof typeof labels;
export function ProfileField({
  name,
  p,
  set,
}: {
  name: AccountKey;
  p: Partial<UserAccountProfile>;
  set: (v: Partial<UserAccountProfile>) => void;
}) {
  const { s } = useApp();
  const label = labels[name];
  const options =
    name === "cuisine"
      ? ["", ...cuisines]
      : name === "goal"
        ? ["冲级", "赚钱", "均衡"]
        : name === "effect"
          ? ["待测", "是", "否"]
          : null;
  if (options)
    return (
      <label className="field">
        {label}
        <select
          value={String(p[name] ?? "")}
          onChange={(e) => set({ [name]: e.target.value || null })}
        >
          {options.map((x) => (
            <option key={x} value={x}>
              {!x ? "待填" : name === "cuisine" ? x + "菜" : x}
            </option>
          ))}
        </select>
      </label>
    );
  if (name === "main" || name === "side")
    return (
      <label className="field">
        {label}
        <input
          value={p[name] ?? ""}
          list={name}
          maxLength={30}
          placeholder="输入或选择"
          onChange={(e) => set({ [name]: e.target.value })}
        />
        <datalist id={name}>
          {s.dishes
            .filter((d) => d.category === (name === "main" ? "主菜" : "配餐"))
            .map((d) => (
              <option key={d.id} value={d.name} />
            ))}
        </datalist>
      </label>
    );
  return (
    <Field
      label={label}
      value={p[name] as number | null}
      min={name === "level" ? 1 : 0}
      decimal={name === "speed" || name === "exp"}
      onChange={(v) => set({ [name]: v })}
      clear={() => set({ [name]: null })}
    />
  );
}
export function ProfileEditor({ close }: { close: () => void }) {
  const { s, patch, toast } = useApp(),
    [p, set] = useState(s.profile);
  return (
    <Sheet title="手动更新餐厅" close={close}>
      <div className="pair">
        {(Object.keys(labels) as AccountKey[]).map((name) => (
          <ProfileField
            key={name}
            name={name}
            p={p}
            set={(v) => set({ ...p, ...v })}
          />
        ))}
      </div>
      <p>留空表示未知，填 0 表示已用完。绿券余额会同步至精算。</p>
      <button
        className="primary w-full"
        onClick={() => {
          patch({
            profile: profileSchema.parse({ ...p, updatedAt: Date.now() }),
          });
          close();
          toast("已更新餐厅和建议");
        }}
      >
        保存并刷新建议
      </button>
    </Sheet>
  );
}
export function ScanButton() {
  const { openScan } = useApp();
  return (
    <button className="primary w-full" onClick={openScan}>
      <ScanLine size={18} /> AI 截屏录入
    </button>
  );
}
export function Dashboard() {
  const { s, openProfile, patch, now } = useApp(),
    p = s.profile;
  const minute = Math.floor(now / 60000);
  const actions = useMemo(
    () => advise(p, s.dishes, s, s, s.budget, minute * 60000),
    [s, minute, p],
  );
  function go(item: Advice) {
    if (item.action === "档案") return openProfile();
    if (item.action === "积分")
      return document.getElementById("points")?.scrollIntoView();
    if (item.pair)
      patch({
        base: item.pair[0],
        target: item.pair[1],
        cost: item.pair[1] === s.target ? s.cost : 0,
      });
    if (item.action === "实测") patch({ size: 0 });
    location.hash = { 实测: "lab", 精算: "calc", 菜谱: "dishes" }[item.action];
  }
  return (
    <>
      <section className="overview">
        <div className="row">
          <h2>
            <Store />
            我的餐厅现状
          </h2>
          <em>
            {p.level ? "Lv." + p.level : "待录入"} ·{" "}
            {p.cuisine ? p.cuisine + "菜 · " : ""}
            {p.goal}
          </em>
        </div>
        <Stats
          items={[
            ["餐厅金币", p.coins ?? "—"],
            ["绿券", p.tickets ?? "—"],
            ["蓝钻", p.diamonds ?? "—"],
          ]}
        />
        {p.updatedAt ? (
          <>
            <small>
              主菜 {p.main || "—"} × {p.mainStock ?? "—"}　配餐 {p.side || "—"}{" "}
              × {p.sideStock ?? "—"}
            </small>
            <small>
              外卖 小 {p.small ?? "—"} / 中 {p.medium ?? "—"} / 大{" "}
              {p.large ?? "—"} ·{" "}
              {new Date(p.updatedAt).toLocaleString("zh-CN", {
                month: "numeric",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              更新
            </small>
          </>
        ) : (
          <small>录入等级、余额和在售菜，查看适合你的下一步。</small>
        )}
        <div className="pair">
          <ScanButton />
          <button className="soft" onClick={openProfile}>
            手动更新
          </button>
        </div>
      </section>
      <section className="advice">
        <h2>
          <Compass />
          此刻最该做什么
        </h2>
        {actions.map((a, i) => (
          <article key={a.title}>
            <div className="row">
              <b>
                <em className={i ? "" : "green"}>
                  {i === 0 ? "优先" : i <= 2 ? "建议" : "随后"}
                </em>{" "}
                {a.title}
              </b>
              <button className="link" onClick={() => go(a)}>
                {a.action}
                <ChevronRight size={14} />
              </button>
            </div>
            <p>{a.detail}</p>
          </article>
        ))}
      </section>
    </>
  );
}
