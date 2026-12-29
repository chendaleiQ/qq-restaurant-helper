import { useMemo } from "react";
import { Diamond, Ticket, Truck, ChartLine } from "lucide-react";
import {
  campaign,
  exchange,
  plans,
  upgrade,
  verdict,
  type Plan,
} from "./lib/formulas";
import { replace, useApp } from "./state";
import { Stats, Field, Tick, Seg, fmt } from "./ui";
function Chart({ dp, n }: { dp: Plan[]; n: number }) {
  const { single } = useApp().s.official.shopPricing;
  const max = Math.max(100, Math.ceil(n / 100) * 100);
  const x = (v: number) => 34 + (v * 270) / max,
    y = (cost: number) => 143 - (cost * 125) / (single * max);
  const points = dp
    .slice(0, max + 1)
    .map((p, i) => [x(i), y(p.cost)].join(","))
    .join(" ");
  return (
    <div className="chart">
      <h3>
        <ChartLine size={16} />
        蓝钻支出曲线
      </h3>
      <svg
        viewBox="0 0 320 180"
        role="img"
        aria-label={
          "需要 " +
          n +
          " 个，单买 " +
          n * single +
          " 钻，组合 " +
          dp[n].cost +
          " 钻"
        }
      >
        {[0, single / 2, single].map((v) => (
          <g key={v}>
            <path
              d={"M34 " + y(v * max) + "h270"}
              stroke="currentColor"
              opacity=".15"
            />
            <text x={28} textAnchor="end" y={y(v * max) + 4}>
              {v * max}
            </text>
          </g>
        ))}
        <path
          d="M34 143L304 18"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeDasharray="5 4"
        />
        <polyline
          points={points}
          fill="none"
          stroke="var(--orange)"
          strokeWidth={2.6}
        />
        {[16, 35, 75].map((v, i) => (
          <g key={v}>
            <circle cx={x(v)} cy={y(dp[v].cost)} fill="var(--ink)" r="2.6" />
            <text
              textAnchor="middle"
              x={x(v)}
              y={max >= 300 && i === 1 ? 175 : 159}
            >
              {v}
            </text>
          </g>
        ))}
        <text x="304" textAnchor="end" y="159">
          {max} 个
        </text>
        <path
          d={"M" + x(n) + " 143V" + y(dp[n].cost)}
          stroke="var(--orange)"
          strokeDasharray="3 2"
        />
        <circle
          cx={x(n)}
          cy={y(dp[n].cost)}
          r="5"
          fill="var(--orange)"
          stroke="var(--card)"
          strokeWidth="2"
        />
      </svg>
      <div className="row">
        <small>┄ 单买</small>
        <small className="accent">━ 最优组合</small>
        <small>● 当前 {n} 个</small>
      </div>
    </div>
  );
}
export default function Calc() {
  const { s, patch } = useApp();
  const pricing = s.official.shopPricing;
  const { week40, day20, single, personal, team, tickets10 } = pricing,
    unit = week40 / 40,
    threshold = (unit * 10) / tickets10;
  const dp = useMemo(
    () => plans(s.weeks, s.daysLeft, pricing),
    [s.weeks, s.daysLeft, pricing],
  );
  const n = s.n,
    p = dp[n],
    tip = upgrade(dp, n, single);
  const plan = campaign(
    s.tickets,
    s.tier ? team : personal,
    s.limited ? s.limit : Infinity,
    tickets10,
  );
  return (
    <>
      <section>
        <h2>
          <Diamond />
          小外卖最省组合
        </h2>
        <Field
          label="需要的小外卖数量 · 1–600"
          value={n}
          min={1}
          max={600}
          onChange={(n) => patch({ n })}
        />
        <div className="chips">
          {[16, 35, 40, 60, 100, 400].map((i) => (
            <button
              aria-pressed={i === n}
              key={i}
              onClick={() => patch({ n: i })}
            >
              {i}
            </button>
          ))}
        </div>
        <div className="pair">
          <Field
            label="剩余周包 · 0–10"
            value={s.weeks}
            onChange={(weeks) => patch({ weeks })}
            max={10}
          />
          <Field
            label="剩余日包 · 0–10"
            value={s.daysLeft}
            onChange={(daysLeft) => patch({ daysLeft })}
            max={10}
          />
        </div>
        <p>
          周包 40 个 {week40} 钻 · 日包 20 个 {day20} 钻<br />
          单买每个 {single} 钻
        </p>
        <div className="result">
          <div className="row">
            <div>
              <small>最低蓝钻</small>
              <strong>
                {p.cost} <span>钻</span>
              </strong>
            </div>
            <b>省 {single * n - p.cost} 钻</b>
          </div>
          <div>
            周包 × {p.week}　日包 × {p.day}　单买 × {p.single}
          </div>
          <small>
            到手 {n + p.surplus} 个 · 盈余 {p.surplus} 个 ·{" "}
            {fmt(p.cost / (n + p.surplus))} 钻/个
          </small>
        </div>
        {tip && (
          <div className="hint">
            {tip.extra ? "只多花 " + tip.extra + " 钻" : "同价"}换{tip.kind}，共{" "}
            {tip.total} 个，多拿 {tip.total - n} 个。
          </div>
        )}
        {(!s.weeks || !s.daysLeft || p.single >= 17) && (
          <p>
            已按剩余额度计算，{!s.weeks ? "周包已用完。" : ""}
            {!s.daysLeft ? "日包已用完。" : ""}超出可用礼包的缺口按单买补齐。
          </p>
        )}
        <Chart dp={dp} n={n} />
        <p>16、35、75 为原价满额度参考点。修改限额后以曲线为准。</p>
      </section>
      <section>
        <h2>
          <Ticket />
          绿券与爆单计划
        </h2>
        <div className="pair">
          <Field
            label="当前绿券余额"
            value={s.profile.tickets}
            onChange={(balance) => patch({ balance })}
            clear={() =>
              patch({
                profile: { ...s.profile, tickets: null, updatedAt: Date.now() },
              })
            }
          />
          <Field
            label="心理估值 · 钻/券"
            decimal
            value={s.value}
            onChange={(value) => patch({ value })}
          />
        </div>
        <div className="hint">
          临界值 ≈ <b>{threshold.toFixed(3)} 钻/券</b> ·{" "}
          {s.value === threshold
            ? "两者等价"
            : s.value < threshold
              ? "绿券更划算"
              : "蓝钻周包更划算"}
          <br />
          余额理论可兑{" "}
          {s.profile.tickets === null
            ? "待填"
            : exchange(s.balance, Infinity, tickets10) + " 个小外卖"}
        </div>
        <p>
          10 个需 {tickets10} 券，按周包单价折算为 {unit * 10} 钻。
        </p>
        <h3>爆单计划</h3>
        <Seg
          label="爆单计划"
          options={[
            "个人进阶 · " + personal + " 钻",
            "合作档 · " + team + " 钻",
          ]}
          index={s.tier}
          set={(tier) => patch({ tier })}
        />
        <Field
          label="预计能领到的绿券"
          value={s.tickets}
          onChange={(tickets) => patch({ tickets })}
        />
        <Tick checked={s.limited} toggle={() => patch({ limited: !s.limited })}>
          应用 {tickets10} 券礼包限购
        </Tick>
        {s.limited && (
          <Field
            label={
              ["测算期", "每日", "每周"][s.period] + "限购包数 · 按一个周期计算"
            }
            value={s.limit}
            onChange={(limit) => patch({ limit })}
          />
        )}
        <Stats
          items={[
            ["可兑小外卖", plan.count + " 个"],
            ["折合蓝钻", fmt(plan.unit) + " 钻/个"],
          ]}
        />
        <p>只计算预计领券兑换的外卖，未计其他奖励。可在实测页同步限购。</p>
        <div className="danger">直升 10 级是爆单计划等级，不是餐厅等级！</div>
      </section>
      <section>
        <h2>
          <Truck />
          中、大外卖值不值
        </h2>
        <p>
          基准按周包 {unit}{" "}
          钻/个。可在实测页同步小外卖均值，利润和库存仅作参考。
        </p>
        <div className="grid grid-cols-3 gap-2">
          {(["E", "G", "q"] as const).map((key, i) => (
            <Field
              key={key}
              label={["经验 E", "利润 G", "消耗 q"][i]}
              decimal
              min={i === 1 ? -1e12 : 0}
              value={s[key]}
              onChange={(v) => patch({ [key]: v })}
            />
          ))}
        </div>
        {["中", "大"].map((size, i) => {
          const price = s.prices[i],
            xp = s.experiences[i],
            r = verdict(s.E, price, xp, unit);
          return (
            <div key={size}>
              <h3>{size}外卖</h3>
              <div className="pair">
                <Field
                  label="价格 P · 蓝钻"
                  decimal
                  value={price}
                  onChange={(v) => patch({ prices: replace(s.prices, i, v) })}
                />
                <Field
                  label="实测经验"
                  decimal
                  value={xp}
                  onChange={(v) =>
                    patch({ experiences: replace(s.experiences, i, v) })
                  }
                />
              </div>
              <div className={!r ? "neutral" : r.good ? "good" : "danger"}>
                {r ? (
                  <>
                    <b>● {r.good ? "划算" : "血亏"}</b> · 门槛 ≥ {fmt(r.target)}{" "}
                    经验
                    <br />
                    每千经验蓝钻 · 小 {fmt(r.smallCost)} / {size}{" "}
                    {fmt(r.largeCost)}
                  </>
                ) : s.E ? (
                  "● 待录入价格与经验"
                ) : (
                  "● 待录入基准经验"
                )}
              </div>
            </div>
          );
        })}
        <p>门槛 = 价格 ÷ {unit} × 小外卖经验，仅按经验判断。</p>
      </section>
    </>
  );
}
