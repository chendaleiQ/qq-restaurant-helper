import {
  Clock3,
  Copy,
  Flag,
  ListChecks,
  ShieldAlert,
  TicketCheck,
  Gift,
  ChevronDown,
} from "lucide-react";
import { useApp, replace } from "./state";
import { dateKey, exchange, score } from "./lib/formulas";
import { Dashboard } from "./components/Profile";
import { Stats, Tick } from "./ui";
const tasks = [
  "每日免费外卖",
  "开业分享外卖",
  "每日进入餐厅",
  "接待 5 名顾客",
  "好友餐厅互动 1 次",
  "查看今日雇佣随机增益",
  "6 级跨系互助偷师",
];
const routes = [
  [
    "先领免费外卖，再分享给好友",
    "做完 3 项绿券任务，优先升到 2 级",
    "6 级找好友跨系偷师，留足学菜积分",
  ],
  [
    "先拿每日 150 绿券，再核对兑换限购",
    "按能领到的券量算个人进阶成本",
    "缺少外卖时，再比较日包和周包",
  ],
  [
    "先确认冲榜目标，算清缺多少经验",
    "用小外卖实测值比较中、大外卖",
    "核对周包和日包余量，再按缺口购买",
  ],
];
const traps = [
  "先靠免费资源升 2 级，别急着囤外卖。",
  "先查兑换上限，别按满领无限购的价格直接买进阶。",
  "未验证增益对外卖生效前，别把加成算进冲榜预算。",
];
function countdown(deadline: string, now: number) {
  const t = Math.ceil((Date.parse(deadline + "T23:59:59+08:00") - now) / 1000);
  if (t <= 0) return "已结束";
  return (
    Math.floor(t / 86400) +
    "天 " +
    [Math.floor(t / 3600) % 24, Math.floor(t / 60) % 60, t % 60]
      .map((v) => String(v).padStart(2, "0"))
      .join(":")
  );
}
function coupons(day: boolean[]) {
  return day.slice(2, 5).filter(Boolean).length * 50;
}
export default function Today() {
  const { s, patch, now, toast } = useApp();
  const date = dateKey(new Date(now)),
    checks = s.days[date] ?? Array<boolean>(7).fill(false);
  const total =
    Object.values(s.days).reduce((x, v) => x + coupons(v), 0) +
    200 * +s.mail +
    20 * +s.first;
  const done = checks.filter(Boolean).length;
  const points = score(s.regular, s.major[0], s.major[1], s.major[2]);
  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast("已复制");
    } catch {
      prompt("长按选中并复制口令", code);
    }
  }
  return (
    <>
      <Dashboard />
      <section className="hero">
        <div className="row">
          <h2>
            <Clock3 />
            活动倒计时
          </h2>
          <span>北京时间</span>
        </div>
        <div className="pair">
          {s.official.events.map(({ name, end }) => {
            return (
              <div key={name}>
                <b>{name}</b>
                <strong>{countdown(end, now)}</strong>
                <small>{end.slice(5).replace("-", "/")} 23:59 结束</small>
              </div>
            );
          })}
        </div>
      </section>
      <section className="route">
        <h2>
          <Flag />
          {["零氪", "微氪", "冲榜"][s.budget]}优先级
        </h2>
        <ol>
          {routes[s.budget].map((text, i) => (
            <li key={text}>
              <b>{i + 1}</b>
              {text}
            </li>
          ))}
        </ol>
        <details>
          <summary>
            <ShieldAlert size={17} />
            避坑红牌 · 2 级是质变点
            <ChevronDown size={17} />
          </summary>
          <p>{traps[s.budget]}</p>
          <p>
            2 级解锁白开水，配餐槽 0 → 1，餐槽容量 40 → 60，桌椅上限 2 →
            3，外卖订单 +1。
          </p>
          <p>
            农场、牧场、餐厅钱包独立。别花大钱买花盆堵路、摆 U
            型或挡厨房。别套用 nong.me 的 409 道《回忆餐厅》旧图鉴。
          </p>
        </details>
      </section>
      <section>
        <div className="row">
          <h2>
            <ListChecks />
            今日必做
          </h2>
          <b className="muted">
            {date.slice(5).replace("-", "/")} · {done}/7
          </b>
        </div>
        <div className="track">
          <div style={{ width: (done * 100) / 7 + "%" }} />
        </div>
        {tasks.map((t, i) => (
          <Tick
            key={t}
            checked={checks[i]}
            toggle={() =>
              patch({
                days: { ...s.days, [date]: replace(checks, i, !checks[i]) },
              })
            }
          >
            <span>{t}</span>
            {i < 5 && (
              <em className={i >= 2 ? "green" : ""}>
                {["1 个", "2 个 · 需好友点击"][i] ?? "+50 绿券"}
              </em>
            )}
          </Tick>
        ))}
        <Stats
          items={[
            ["今日绿券", coupons(checks) + "/150"],
            ["累计领券", total],
            [
              "理论可兑",
              exchange(total, Infinity, s.official.shopPricing.tickets10) +
                " 个",
            ],
          ]}
        />
        <p>
          {s.official.shopPricing.tickets10} 绿券兑 10
          个小外卖，限购待实测。累计未扣除消费，每日勾选按本地日期重置。
        </p>
        <Tick checked={s.mail} toggle={() => patch({ mail: !s.mail })}>
          更新邮件已领<em className="green">+200 绿券</em>
        </Tick>
        <Tick checked={s.first} toggle={() => patch({ first: !s.first })}>
          首次外卖已领<em className="green">+20 绿券</em>
        </Tick>
      </section>
      <section id="points">
        <h2>
          <TicketCheck />
          开业大吉 · 240 分末档
        </h2>
        <div className="row">
          <b>常规 21 项 · {s.regular} 分</b>
          <button className="link" onClick={() => patch({ regular: 210 })}>
            一键设满
          </button>
        </div>
        <input
          aria-label="常规积分"
          type="range"
          min={0}
          max={210}
          step={10}
          value={s.regular}
          onChange={(e) => patch({ regular: +e.target.value })}
        />
        {["雇佣员工 8 次", "学会 9 道主餐 + 配餐", "餐厅升到 25 级"].map(
          (t, i) => (
            <Tick
              key={t}
              checked={s.major[i]}
              toggle={() => patch({ major: replace(s.major, i, !s.major[i]) })}
            >
              {t}
              <em>+20 分</em>
            </Tick>
          ),
        )}
        <Stats
          items={[
            ["总分", points.total],
            ["距末档", points.gap],
            ["容错分", points.spare],
          ]}
        />
        <div className={points.skip ? "good" : "hint"}>
          {points.skip
            ? "可跳过 25 级，其他项目已够 240 分"
            : "不升 25 级还差 " +
              (240 - points.total + (s.major[2] ? 20 : 0)) +
              " 分"}
        </div>
        <p>攻略线索，请核对自己账号的活动页。</p>
      </section>
      <section>
        <h2>
          <Gift />
          开服口令
        </h2>
        {s.official.redeemCodes.map((code) => (
          <button className="code row" key={code} onClick={() => copy(code)}>
            {code}
            <Copy size={17} />
          </button>
        ))}
        <p>实拍奖励偏农场资源，具体与有效期以游戏内兑换为准。</p>
      </section>
    </>
  );
}
