import { useState } from "react";
import { BookOpen, Plus, Pencil, Scale, LockKeyhole } from "lucide-react";
import { compare, payback } from "./lib/formulas";
import { defaults, cuisines, useApp, type Dish } from "./state";
import { Field, Seg, Sheet, Stats, fmt, percent } from "./ui";
function Editor({ item, close }: { item: Dish; close: () => void }) {
  const { s, patch, toast } = useApp();
  const [d, set] = useState(item);
  const update = (v: Partial<Dish>) => set({ ...d, ...v });
  const existing = s.dishes.some((x) => x.id === d.id);
  function save() {
    const dish = { ...d, name: d.name.trim() };
    patch({
      dishes: existing
        ? s.dishes.map((x) => (x.id === d.id ? dish : x))
        : [dish, ...s.dishes],
      cuisine: 0,
      category: 0,
    });
    close();
    toast("菜品已保存");
  }
  return (
    <Sheet title={existing ? "编辑菜品" : "新增菜品"} close={close}>
      <label className="field">
        菜名
        <input
          value={d.name}
          maxLength={30}
          onChange={(e) => update({ name: e.target.value })}
        />
      </label>
      <div className="pair">
        <label className="field">
          菜系
          <select
            value={d.cuisine}
            onChange={(e) =>
              update({ cuisine: e.target.value as Dish["cuisine"] })
            }
          >
            {cuisines.map((c) => (
              <option key={c} value={c}>
                {c}菜
              </option>
            ))}
          </select>
        </label>
        <Field
          label="利润"
          value={d.profit}
          onChange={(profit) => update({ profit })}
        />
      </div>
      <Seg
        label="菜品类别"
        options={["主菜", "配餐"]}
        index={+(d.category === "配餐")}
        set={(i) => update({ category: i ? "配餐" : "主菜" })}
      />
      <div className="pair">
        <Field
          label="等级"
          min={1}
          value={d.level}
          onChange={(level) => update({ level })}
          clear={() => update({ level: null })}
        />
        <Field
          label="经验"
          value={d.xp}
          onChange={(xp) => update({ xp })}
          clear={() => update({ xp: null })}
        />
      </div>
      <Field
        label="学习成本 · 金币（选填）"
        value={d.studyCost ?? null}
        onChange={(studyCost) => update({ studyCost })}
        clear={() => update({ studyCost: undefined })}
      />
      <button className="primary" disabled={!d.name.trim()} onClick={save}>
        保存菜品
      </button>
      {existing && (
        <button
          className="danger"
          onClick={() => {
            if (confirm("确定删除「" + item.name + "」？")) {
              patch({ dishes: s.dishes.filter((x) => x.id !== d.id) });
              close();
            }
          }}
        >
          删除菜品
        </button>
      )}
    </Sheet>
  );
}
function signed(n: number) {
  return (n > 0 ? "+" : "") + fmt(n);
}
function PK({ a, b }: { a: Dish; b: Dish }) {
  const { s, patch } = useApp();
  const gold = compare(a.profit, b.profit),
    xp = a.xp !== null && b.xp !== null ? compare(a.xp, b.xp) : null;
  const { units, net } = payback(
    a.profit,
    b.profit,
    b.studyCost ?? s.cost,
    s.sales,
  );
  const growth = (v: ReturnType<typeof compare> | null) =>
    v
      ? signed(v.diff) +
        (v.growth === null ? "" : " (" + signed(v.growth) + "%)")
      : "待补经验";
  return (
    <>
      <Stats
        items={[
          ["利润差与增幅", growth(gold)],
          ["经验差与增幅", growth(xp)],
        ]}
      />
      <Stats
        items={[
          ["金币胜出需超过", percent(gold.ratio)],
          ["经验持平销量比", percent(xp?.ratio ?? null)],
        ]}
      />
      <div className="pair">
        <Field
          label="学习成本 · 金币"
          value={b.studyCost ?? (s.cost || null)}
          clear={() =>
            patch({
              cost: 0,
              dishes: s.dishes.map((d) =>
                d.id === b.id ? { ...d, studyCost: undefined } : d,
              ),
            })
          }
          onChange={(cost) =>
            patch({
              cost: 0,
              dishes: s.dishes.map((d) =>
                d.id === b.id ? { ...d, studyCost: cost } : d,
              ),
            })
          }
        />
        <Field
          label="预计销量 · 份"
          value={s.sales}
          onChange={(sales) => patch({ sales })}
        />
      </div>
      <p>
        研发回本 ·{" "}
        {b.studyCost === undefined && !s.cost
          ? "请填入学习成本"
          : b.studyCost === 0
            ? "无需学习费"
            : units
              ? units + " 份"
              : "利润无提升，无法回本"}
      </p>
      <div className="hint">
        <b>
          {gold.diff < 0
            ? "利润降级"
            : net !== null && net > a.profit
              ? "推荐换菜"
              : "慎学过渡菜"}
        </b>
        <br />
        每份净利 · 基准 {a.profit} / 目标 {fmt(net)} 金币
      </div>
      <p>
        假设两道菜销量相同，目标菜每份摊销学习成本。
        {b.studyCost === undefined && !s.cost ? "当前按零成本估算。" : ""}
      </p>
    </>
  );
}
export default function Dishes() {
  const { s, patch } = useApp();
  const [editor, edit] = useState<Dish | null>(null);
  const filtered = s.dishes.filter(
    (d) =>
      (!s.cuisine || d.cuisine === cuisines[s.cuisine - 1]) &&
      (!s.category || d.category === ["", "主菜", "配餐"][s.category]),
  );
  const a = s.dishes.find((d) => d.id === s.base) ?? s.dishes[0];
  const b =
    s.dishes.find((d) => d.id === s.target && d !== a) ??
    s.dishes.find((d) => d !== a);
  return (
    <>
      <section>
        <div className="row">
          <h2>
            <BookOpen />
            菜品库
          </h2>
          <button
            className="primary"
            onClick={() =>
              edit({
                id: crypto.randomUUID(),
                name: "",
                cuisine: cuisines[s.cuisine - 1] ?? "苏",
                category: s.category === 2 ? "配餐" : "主菜",
                level: null,
                xp: null,
                profit: 0,
              })
            }
          >
            <Plus size={17} />
            新增
          </button>
        </div>
        <p>
          公开数据更新于 {s.official.updatedAt}
          。界面显示的就是利润，无需再减进货成本。
        </p>
        <div className="pair">
          <select
            aria-label="筛选菜系"
            value={s.cuisine}
            onChange={(e) => patch({ cuisine: +e.target.value })}
          >
            {["全部菜系", ...cuisines.map((c) => c + "菜")].map((c, i) => (
              <option key={c} value={i}>
                {c}
              </option>
            ))}
          </select>
          <Seg
            label="筛选类别"
            options={["全部", "主菜", "配餐"]}
            index={s.category}
            set={(category) => patch({ category })}
          />
        </div>
        {filtered.map((d) => {
          const sample = defaults.find((x) => x.id === d.id);
          const proven =
            sample &&
            Object.keys(sample).every(
              (k) => sample[k as keyof Dish] === d[k as keyof Dish],
            );
          const incomplete = d.xp === null || d.level === null;
          return (
            <button key={d.id} className="row dish" onClick={() => edit(d)}>
              <div>
                <b>{d.name}</b>{" "}
                <em className={proven ? "green" : ""}>
                  {proven ? "已实证" : "自录"}
                </em>
                <small>
                  {d.cuisine}菜 · {d.category} ·{" "}
                  {d.level === null ? "等级待补" : d.level + " 级"}
                </small>
              </div>
              <div>
                <b>利润 {d.profit}</b>
                <small>经验 {d.xp ?? "待补"}</small>
              </div>
              <Pencil
                size={16}
                aria-label={incomplete ? "补全菜品" : "编辑菜品"}
              />
            </button>
          );
        })}
        {!filtered.length && <p>暂无对应菜品，可点「新增」录入。</p>}
        <button
          className="link"
          onClick={() => {
            if (
              confirm("恢复 6 道默认苏菜并覆盖对它们的修改？新增菜品会保留。")
            )
              patch({
                dishes: [
                  ...defaults,
                  ...s.dishes.filter(
                    (d) => !defaults.some((x) => x.id === d.id),
                  ),
                ],
                cuisine: 0,
                category: 0,
                base: "su0",
                target: "su3",
              });
          }}
        >
          恢复默认菜品
        </button>
      </section>
      <section>
        <h2>
          <Scale />
          双菜 PK 与研发回本
        </h2>
        {a && b ? (
          <>
            <div className="pair">
              {[a, b].map((dish, i) => (
                <label className="field" key={i}>
                  {i ? "目标菜" : "基准菜"}
                  <select
                    value={dish.id}
                    onChange={(e) =>
                      patch(
                        i
                          ? { target: e.target.value, cost: 0 }
                          : {
                              base: e.target.value,
                              cost: 0,
                              target: e.target.value === b.id ? a.id : b.id,
                            },
                      )
                    }
                  >
                    {s.dishes.map((d) => (
                      <option key={d.id} value={d.id} disabled={!!i && d === a}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <PK a={a} b={b} />
          </>
        ) : (
          <p>请先录入至少两道菜。</p>
        )}
      </section>
      <section>
        <h2>
          <LockKeyhole />
          锁菜谱，锁哪一步？
        </h2>
        <p>
          正式服支持手动选择采购上架。锁定上架菜单即可，刻意停学容易卡住开业学菜积分。
        </p>
      </section>
      {editor && <Editor item={editor} close={() => edit(null)} />}
    </>
  );
}
