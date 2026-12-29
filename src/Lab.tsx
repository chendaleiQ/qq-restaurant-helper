import { Truck, Utensils, Timer, CloudMoon, Ticket } from "lucide-react";
import { useApp, sizes, replace } from "./state";
import { Backup, Field, Seg, Stats, fmt, percent } from "./ui";
import { delta, average, gain } from "./lib/formulas";
const answers = ["待测", "是", "否"];
function Takeaway() {
  const { s, patch, toast } = useApp();
  const rows = s.samples.filter((x) => x.size === s.size);
  const mean = average(rows.map((x) => delta(x.values)));
  const r = s.inputs.every((x) => x !== null)
    ? delta(s.inputs as number[])
    : null;
  const valid = r && r.main >= 0 && r.side >= 0 && r.E >= 0;
  function sync() {
    if (s.size === 0) patch(mean);
    else patch({ experiences: replace(s.experiences, s.size - 1, mean.E) });
    toast("已同步到精算");
  }
  return (
    <section>
      <h2>
        <Truck />
        01 外卖实测
      </h2>
      <Seg
        label="外卖大小"
        options={sizes.map((x) => x + "外卖")}
        index={s.size}
        set={(size) => patch({ size })}
      />
      <p>只用 1 个外卖，记录前后读数。库存消耗 q 为主菜与配餐合计。</p>
      {["主菜库存", "配餐库存", "餐厅金币", "餐厅经验"].map((label, i) => (
        <div className="pair" key={label}>
          {[2 * i, 2 * i + 1].map((j) => (
            <Field
              key={j}
              label={label + " · " + (j % 2 ? "后" : "前")}
              value={s.inputs[j]}
              onChange={(v) => patch({ inputs: replace(s.inputs, j, v) })}
              clear={() => patch({ inputs: replace(s.inputs, j, null) })}
            />
          ))}
        </div>
      ))}
      {r && (
        <>
          <Stats
            items={[
              ["消耗 q", r.q],
              ["经验 E", r.E],
              ["利润 G", r.G],
            ]}
          />
          <p>
            主菜消耗 {r.main}，配餐消耗 {r.side}。
            {!valid && "库存增加或经验下降，请核对读数。"}
          </p>
        </>
      )}
      <button
        className="primary w-full"
        disabled={!valid}
        onClick={() => {
          patch({
            samples: [
              ...s.samples,
              { size: s.size, values: s.inputs as number[] },
            ],
            inputs: Array(8).fill(null),
          });
          toast("记录已保存");
        }}
      >
        保存本次实测
      </button>
      {!!rows.length && (
        <>
          <h3>
            {sizes[s.size]}外卖均值 · {rows.length} 次
          </h3>
          <Stats
            items={[
              ["消耗 q", fmt(mean.q)],
              ["经验 E", fmt(mean.E)],
              ["利润 G", fmt(mean.G)],
            ]}
          />
          <button className="soft w-full" onClick={sync}>
            同步{!s.size ? "小外卖均值" : "经验均值"}到精算
          </button>
          <details>
            <summary>查看记录 · {rows.length}</summary>
            {rows.map((row, i) => {
              const d = delta(row.values);
              return (
                <div className="row" key={i}>
                  <small>
                    #{i + 1}　q {d.q} · E {d.E} · G {d.G}
                  </small>
                  <button
                    className="link"
                    onClick={() => {
                      if (confirm("删除此条记录？"))
                        patch({ samples: s.samples.filter((x) => x !== row) });
                    }}
                  >
                    删除
                  </button>
                </div>
              );
            })}
          </details>
        </>
      )}
    </section>
  );
}
function Layout() {
  const { s, patch, now } = useApp();
  const left = s.until
    ? Math.max(0, Math.ceil((s.until - now) / 1000))
    : s.remaining;
  const [a, b, c, d] = s.layout;
  const normal = a !== null && d !== null ? (a + d) / 20 : null,
    other = b !== null && c !== null ? (b + c) / 20 : null;
  return (
    <section>
      <h2>
        <Timer />
        03 布局 A/B
      </h2>
      <p>每段 10 分钟，保持菜品和增益相同。按下方顺序记录库存消耗量。</p>
      <div className="row">
        <strong className="clock">
          {[Math.floor(left / 60), left % 60]
            .map((x) => String(x).padStart(2, "0"))
            .join(":")}
        </strong>
        <button
          className="primary"
          onClick={() =>
            patch(
              s.until && left
                ? { until: 0, remaining: left }
                : { until: Date.now() + (left || 600) * 1000 },
            )
          }
        >
          {s.until && left
            ? "暂停"
            : left === 600
              ? "开始"
              : left
                ? "继续"
                : "再来一轮"}
        </button>
        <button
          className="soft"
          onClick={() => patch({ until: 0, remaining: 600 })}
        >
          重置
        </button>
      </div>
      <div className="pair">
        {["A1 · 普通", "B1 · U 型", "B2 · U 型", "A2 · 普通"].map((v, i) => (
          <Field
            key={v}
            label={v}
            value={s.layout[i]}
            onChange={(n) => patch({ layout: replace(s.layout, i, n) })}
            clear={() => patch({ layout: replace(s.layout, i, null) })}
          />
        ))}
      </div>
      <Stats
        items={[
          ["普通 / 分", fmt(normal)],
          ["U 型 / 分", fmt(other)],
          [
            "U 型相对差",
            percent(
              normal && other !== null ? (other / normal - 1) * 100 : null,
            ),
          ],
        ]}
      />
    </section>
  );
}
function Offline() {
  const { s, patch } = useApp();
  const rates = s.loss.map((x, i) => (x === null ? null : x / s.minutes[i]));
  return (
    <section>
      <h2>
        <CloudMoon />
        04 离线衰减
      </h2>
      {["在线", "短离线", "长离线"].map((v, i) => {
        const r = rates[i],
          base = rates[0];
        return (
          <div key={v}>
            <div className="pair">
              <Field
                label={v + " · 库存降幅"}
                value={s.loss[i]}
                onChange={(n) => patch({ loss: replace(s.loss, i, n) })}
                clear={() => patch({ loss: replace(s.loss, i, null) })}
              />
              <Field
                label="时长 · 分钟"
                min={1}
                value={s.minutes[i]}
                onChange={(n) => patch({ minutes: replace(s.minutes, i, n) })}
              />
            </div>
            <p>
              {fmt(r)} 份/分
              {i > 0 &&
                " · 离线/在线 " +
                  percent(base && r !== null ? (r / base) * 100 : null)}
            </p>
          </div>
        );
      })}
    </section>
  );
}
function Cap() {
  const { s, patch, toast } = useApp(),
    g = gain(s.speed, s.exp);
  return (
    <section>
      <h2>
        <Ticket />
        05 绿券限购与雇佣增益
      </h2>
      <p>
        {s.official.shopPricing.tickets10} 绿券兑换 10
        个小外卖，按实际页面记录限额。
      </p>
      <Seg
        label="限购周期"
        options={["待测", "无限购", "日限购", "周限购"]}
        index={s.cap === null ? 0 : s.cap + 1}
        set={(v) => patch({ cap: v === 0 ? null : v - 1 })}
      />
      {!!s.cap && (
        <Field
          label="每周期上限 · 包"
          value={s.capCount}
          onChange={(capCount) => patch({ capCount })}
        />
      )}
      <button
        className="soft w-full"
        disabled={s.cap === null}
        onClick={() => {
          patch({ limited: !!s.cap, period: s.cap ?? 0, limit: s.capCount });
          toast("限购已同步到精算");
        }}
      >
        同步限购到精算
      </button>
      <div className="pair">
        <Field
          label="速度增益 s%"
          decimal
          value={s.speed}
          onChange={(speed) => patch({ speed })}
        />
        <Field
          label="经验增益 e%"
          decimal
          value={s.exp}
          onChange={(exp) => patch({ exp })}
        />
      </div>
      <h3>对使用外卖生效吗？</h3>
      <Seg
        label="外卖增益"
        options={answers}
        index={s.effect}
        set={(effect) => patch({ effect })}
      />
      <Stats
        items={[
          ["独立相乘", percent(g.product)],
          ["直接相加", percent(g.sum)],
        ]}
      />
      <p>两种假设供对照，实际叠加方式待验证。</p>
    </section>
  );
}
export default function Lab() {
  const { s, patch } = useApp();
  return (
    <>
      <Backup />
      <Takeaway />
      <section>
        <h2>
          <Utensils />
          02 配餐联动
        </h2>
        {[
          "主菜与配餐同步各扣 1 份？",
          "经验直接相加？",
          "主菜断货后配餐能单卖？",
        ].map((q, i) => (
          <div key={q}>
            <h3>{q}</h3>
            <Seg
              label={q}
              options={answers}
              index={s.side[i]}
              set={(v) => patch({ side: replace(s.side, i, v) })}
            />
          </div>
        ))}
        <label className="field">
          备注
          <textarea
            value={s.note}
            maxLength={2000}
            onChange={(e) => patch({ note: e.target.value })}
          />
        </label>
      </section>
      <Layout />
      <Offline />
      <Cap />
    </>
  );
}
