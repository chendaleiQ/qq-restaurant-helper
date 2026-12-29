import { useEffect, useState, useRef } from "react";
import { requestBody } from "../../server/recognition.mjs";
import { safeUrl } from "../lib/official";
import {
  applyScan,
  compress,
  findDish,
  parseScan,
  type Candidate,
} from "../lib/aiParser";
import { useApp, cuisines } from "../state";
import { Field, Sheet, Seg, Tick } from "../ui";
import { ProfileField, labels, type AccountKey } from "./Profile";

type Scan = ReturnType<typeof parseScan>;
function Review({
  scan,
  close,
  back,
}: {
  scan: Scan;
  close: () => void;
  back: () => void;
}) {
  const { s, patch, toast } = useApp();
  const [profile, edit] = useState(scan.profile),
    [rows, set] = useState<Candidate[]>(scan.dishes),
    [error, report] = useState("");
  const [ignored, skip] = useState<string[]>([]);
  const keys = Object.keys(scan.profile) as AccountKey[];
  const toggle = (key: string) => () =>
    skip((v) => (v.includes(key) ? v.filter((k) => k !== key) : [...v, key]));
  const chosen = keys.filter((k) => !ignored.includes(k));
  const selected = rows.filter((_, i) => !ignored.includes(String(i)));
  function save() {
    try {
      patch(
        applyScan(
          s,
          Object.fromEntries(chosen.map((k) => [k, profile[k]])),
          selected,
          Date.now(),
        ),
      );
      close();
      location.hash = "today";
      window.scrollTo(0, 0);
      toast("已写入，建议已刷新");
    } catch (e) {
      report(e instanceof Error ? e.message : "请核对选中内容");
    }
  }
  return (
    <>
      <p>只写入勾选项。请核对数字，未识别的字段会保留原值。</p>
      {!!scan.uncertain.length && (
        <div className="hint">
          待核实
          {scan.uncertain.map((text, i) => (
            <div key={i}>· {text}</div>
          ))}
        </div>
      )}
      {!keys.length && !rows.length && (
        <p>没有可录入内容，请换一张完整清晰的截图。</p>
      )}
      {keys.map((k) => (
        <div key={k} className="scan-item pair">
          <Tick checked={!ignored.includes(k)} toggle={toggle(k)}>
            {labels[k]}
            <br />
            {s.profile[k] ?? "—"} →
          </Tick>
          <ProfileField
            name={k}
            p={profile}
            set={(v) => edit({ ...profile, ...v })}
          />
        </div>
      ))}
      {rows.map((row, i) => {
        const old = findDish(s.dishes, row);
        const change = (v: Partial<Candidate>) =>
          set(rows.map((r, j) => (i === j ? { ...r, ...v } : r)));
        return (
          <div className="scan-item" key={i}>
            <Tick
              checked={!ignored.includes(String(i))}
              toggle={toggle(String(i))}
            >
              <em>{old ? "更新" : "新增"}</em>
              {row.name}
            </Tick>
            <div className="pair">
              <label className="field">
                菜系
                <select
                  value={row.cuisine ?? old?.cuisine ?? ""}
                  onChange={(e) =>
                    change({ cuisine: e.target.value as Candidate["cuisine"] })
                  }
                >
                  <option disabled value="">
                    待选
                  </option>
                  {cuisines.map((c) => (
                    <option key={c} value={c}>
                      {c}菜
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                类型
                <select
                  value={row.category ?? old?.category ?? ""}
                  onChange={(e) =>
                    change({
                      category: e.target.value as Candidate["category"],
                    })
                  }
                >
                  <option disabled value="">
                    待选
                  </option>
                  <option>主菜</option>
                  <option>配餐</option>
                </select>
              </label>
              {(["profit", "xp", "level", "studyCost"] as const).map(
                (key, j) => (
                  <Field
                    key={key}
                    min={key === "level" ? 1 : 0}
                    label={
                      ["利润", "经验", "等级", "学习成本"][j] +
                      (old ? " · 原 " + (old[key] ?? "—") : "")
                    }
                    value={row[key] ?? null}
                    onChange={(v) => change({ [key]: v })}
                    clear={() => {
                      const copy = { ...row };
                      delete copy[key];
                      set(rows.map((r, j) => (j === i ? copy : r)));
                    }}
                  />
                ),
              )}
            </div>
          </div>
        );
      })}
      <div className="dialog-action">
        {error && <p role="alert">{error}</p>}
        <button
          className="primary w-full"
          onClick={save}
          disabled={!chosen.length && !selected.length}
        >
          确认写入并刷新建议
        </button>
        <button className="link w-full" onClick={back}>
          重新选择截图
        </button>
      </div>
    </>
  );
}
const storage = "qq-restaurant:scan";
function settings() {
  const defaults = {
    direct: location.hostname !== "qq-restaurant.opentunnel.asia",
    proxy: "./api/recognize",
    base: "",
    model: "",
    key: "",
    pass: "",
  };
  try {
    return {
      ...defaults,
      ...JSON.parse(localStorage.getItem(storage) || "{}"),
    } as typeof defaults;
  } catch {
    return defaults;
  }
}
export default function AiScanModal({ close }: { close: () => void }) {
  const [cfg, update] = useState(settings),
    [health, show] = useState("检测中"),
    [files, select] = useState<File[]>([]),
    [busy, wait] = useState(false),
    [message, report] = useState(""),
    [result, review] = useState<Scan>();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (cfg.direct) return;
    const controller = new AbortController();
    async function check() {
      try {
        const res = await fetch(new URL("health", safeUrl(cfg.proxy)), {
          cache: "no-store",
          redirect: "error",
          credentials: "omit",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(12000),
          ]),
        });
        const data = await res.json();
        if (!controller.signal.aborted)
          show(res.ok && data.ok && data.configured ? "代理在线" : "未配置");
      } catch {
        if (!controller.signal.aborted) show("无法连接");
      }
    }
    show("检测中");
    const debounce = setTimeout(check, 350),
      timer = setInterval(check, 30000);
    return () => {
      controller.abort();
      clearTimeout(debounce);
      clearInterval(timer);
    };
  }, [cfg.proxy, cfg.direct]);
  function field(
    key: "base" | "model" | "key" | "proxy" | "pass",
    label: string,
  ) {
    return (
      <label className="field">
        {label}
        <input
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          type={key === "key" || key === "pass" ? "password" : "text"}
          value={cfg[key]}
          onChange={(e) =>
            update({
              ...cfg,
              [key]: e.target.value,
              ...(key === "base"
                ? { key: "" }
                : key === "proxy"
                  ? { pass: "" }
                  : {}),
            })
          }
        />
      </label>
    );
  }
  async function recognize() {
    report("");
    wait(true);
    const controller = new AbortController();
    pending.current = controller;
    try {
      if (cfg.direct && !/^https?:\/\//i.test(cfg.base.trim()))
        return report("请填写完整的 Base URL。");
      const url = safeUrl(
        cfg.direct
          ? cfg.base.trim().replace(/\/+$/, "") + "/chat/completions"
          : cfg.proxy,
      );
      if (
        cfg.direct
          ? !cfg.base.trim() || !cfg.key.trim() || !cfg.model.trim()
          : !cfg.proxy.trim() || !cfg.pass.trim()
      )
        return report("请填完整识图配置。");
      const images = [];
      for (const file of files) images.push(await compress(file));
      if (controller.signal.aborted) return;
      const body = JSON.stringify(
        cfg.direct ? requestBody(cfg.model.trim(), images) : { images },
      );
      if (body.length > 6 * 1024 * 1024)
        return report("压缩后仍超过 6 MB，请减少图片数量。");
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (cfg.direct) headers.Authorization = "Bearer " + cfg.key.trim();
      else headers["X-App-Passcode"] = cfg.pass.trim();
      const res = await fetch(url, {
        method: "POST",
        body,
        headers,
        redirect: "error",
        cache: "no-store",
        credentials: "omit",
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(75000),
        ]),
      });
      if (!res.ok)
        return report(
          "HTTP " +
            res.status +
            " · " +
            (res.status === 401
              ? "请检查口令或 API Key"
              : res.status === 429
                ? "请求过多，请稍后再试"
                : res.status === 504
                  ? "识图超时，请稍后重试或减少截图张数"
                  : "识图服务暂不可用，请稍后再试"),
        );
      const data = await res.json();
      const scan = parseScan(
        cfg.direct ? data.choices[0].message.content : data,
      );
      try {
        localStorage.setItem(storage, JSON.stringify(cfg));
      } catch {
        report("本机无法保存识图配置");
      }
      review(scan);
    } catch {
      report("未能识别。请检查图片、HTTPS 地址、网络和服务的跨域支持。");
    } finally {
      wait(false);
    }
  }
  return (
    <Sheet title="AI 截屏录入" close={close}>
      {result ? (
        <Review scan={result} close={close} back={() => review(undefined)} />
      ) : (
        <>
          {!cfg.direct && (
            <div className="row">
              <small>私有代理状态</small>
              <em
                role="status"
                className={health === "代理在线" ? "green" : ""}
              >
                {health}
              </em>
            </div>
          )}
          <fieldset className="flow min-w-0" disabled={busy}>
            <Seg
              label="识图模式"
              options={["腾讯云私有代理", "OpenAI 兼容直连"]}
              index={Number(cfg.direct)}
              set={(i) => update({ ...cfg, direct: !!i })}
            />
            {cfg.direct ? (
              <>
                {field("base", "Base URL（含版本路径，如 /v1）")}
                {field("model", "Model · 视觉模型")}
                {field("key", "API Key")}
              </>
            ) : (
              <>
                {field("proxy", "代理识图地址")}
                {field("pass", "访问口令")}
              </>
            )}
            <small>
              选 1–3 张游戏截图。点击识别后，压缩图将发往所填服务
              {cfg.direct ? "" : "及其上游模型"}
              。请先遮挡隐私，只使用可信地址。凭据明文记在本机浏览器，不进入备份。
            </small>
            <input
              aria-label="选择游戏截图"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                const list = Array.from(e.target.files ?? []);
                select(list.length <= 3 ? list : []);
                report(list.length > 3 ? "最多 3 张，请重新选择。" : "");
                if (list.length > 3) e.target.value = "";
              }}
            />
            <button
              className="primary w-full"
              disabled={!files.length}
              onClick={recognize}
            >
              {busy ? "正在识别…" : "开始识别 · " + files.length + " 张"}
            </button>
            <button
              className="link w-full"
              onClick={() => {
                try {
                  localStorage.removeItem(storage);
                  update(settings());
                  report("已清除识图配置");
                } catch {
                  report("无法清除，请检查浏览器权限");
                }
              }}
            >
              清除本机识图配置
            </button>
          </fieldset>
          {message && <p role="alert">{message}</p>}
        </>
      )}
    </Sheet>
  );
}
