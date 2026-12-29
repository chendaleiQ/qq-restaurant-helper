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
import { ImagePlus, X } from "lucide-react";
import { Field, Sheet, Tick } from "../ui";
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
const empty = { base: "", model: "", key: "" };
function settings() {
  try {
    const { base, model, key } = JSON.parse(
      localStorage.getItem(storage) || "{}",
    );
    if ([base, model, key].every((value) => typeof value === "string"))
      return { base, model, key } as typeof empty;
  } catch {
    // Storage may be blocked.
  }
  return empty;
}

type Mode = "checking" | "unavailable" | "direct" | "locked" | "open";
export async function scanMode(signal: AbortSignal): Promise<Mode> {
  try {
    const res = await fetch("./api/health", {
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    });
    // Static hosts serve a 404 or the app shell for unknown routes.
    if (
      res.status === 404 ||
      (res.ok && res.headers.get("content-type")?.includes("text/html"))
    )
      return "direct";
    if (!res.ok) return "unavailable";
    const data = await res.json();
    if (!data.ok || !data.configured) return "unavailable";
    return data.passcodeRequired ? "locked" : "open";
  } catch {
    return "unavailable";
  }
}

function Thumbnail({
  file,
  index,
  remove,
}: {
  file: File;
  index: number;
  remove: () => void;
}) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div>
      <img alt={"截图 " + (index + 1)} src={src} />
      <button
        type="button"
        aria-label={"移除截图 " + (index + 1)}
        onClick={remove}
      >
        <X size={18} />
      </button>
    </div>
  );
}

export default function AiScanModal({ close }: { close: () => void }) {
  const [mode, setMode] = useState<Mode>("checking");
  useEffect(() => {
    if (mode !== "checking") return;
    const controller = new AbortController();
    scanMode(controller.signal).then((next) => {
      if (!controller.signal.aborted) setMode(next);
    });
    return () => controller.abort();
  }, [mode]);

  return (
    <Sheet
      title={
        <>
          AI 截屏录入
          {(mode === "open" || mode === "locked") && (
            <span
              role="status"
              aria-label="识图服务在线"
              className="scan-online"
            />
          )}
        </>
      }
      close={close}
    >
      {mode === "checking" ? (
        <p role="status">正在连接识图服务…</p>
      ) : mode === "unavailable" ? (
        <div className="row">
          <p>识图服务暂不可用</p>
          <button className="soft" onClick={() => setMode("checking")}>
            重试
          </button>
        </div>
      ) : (
        <ScanForm mode={mode} close={close} />
      )}
    </Sheet>
  );
}

export function ScanForm({
  mode,
  close,
}: {
  mode: "open" | "locked" | "direct";
  close: () => void;
}) {
  const direct = mode === "direct";
  const [cfg, update] = useState(() => (direct ? settings() : empty)),
    [pass, setPass] = useState(""),
    [files, select] = useState<File[]>([]),
    [busy, wait] = useState(false),
    [message, report] = useState(""),
    [result, review] = useState<Scan>();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  function field(key: keyof typeof empty, label: string) {
    return (
      <label className="field">
        {label}
        <input
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          type={key === "key" ? "password" : "text"}
          value={cfg[key]}
          onChange={(e) =>
            update({
              ...cfg,
              [key]: e.target.value,
              ...(key === "base" ? { key: "" } : {}),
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
      if (
        direct &&
        (!/^https?:\/\//i.test(cfg.base.trim()) ||
          !cfg.key.trim() ||
          !cfg.model.trim())
      )
        return report("请填写完整的服务地址、模型和 API Key。");
      if (mode === "locked" && !pass.trim()) return report("请输入访问口令。");
      const url = safeUrl(
        direct
          ? cfg.base.trim().replace(/\/+$/, "") + "/chat/completions"
          : "./api/recognize",
      );
      const images = [];
      for (const file of files) images.push(await compress(file));
      if (controller.signal.aborted) return;
      const body = JSON.stringify(
        direct ? requestBody(cfg.model.trim(), images) : { images },
      );
      if (body.length > 6 * 1024 * 1024)
        return report("压缩后仍超过 6 MB，请减少图片数量。");
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (direct) headers.Authorization = "Bearer " + cfg.key.trim();
      if (mode === "locked") headers["X-App-Passcode"] = pass.trim();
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
      if (!res.ok) {
        if (res.status === 429) {
          const info = await res.json().catch(() => null);
          return report(
            info?.error === "daily_limit"
              ? "今日识图额度已用完，请稍后再试。"
              : "识别次数过多，请稍后再试。",
          );
        }
        return report(
          res.status === 401 && mode !== "open"
            ? direct
              ? "请检查 API Key。"
              : "请检查访问口令。"
            : res.status === 504
              ? "识图超时，请稍后重试或减少截图张数。"
              : "识图服务暂不可用，请稍后再试。",
        );
      }
      const data = await res.json();
      const scan = parseScan(direct ? data.choices[0].message.content : data);
      if (direct) {
        try {
          localStorage.setItem(storage, JSON.stringify(cfg));
        } catch {
          report("本机无法保存识图配置");
        }
      }
      review(scan);
    } catch {
      report(
        direct
          ? "未能识别。请检查图片、地址、网络和服务的跨域支持。"
          : "未能识别，请检查图片和网络后重试。",
      );
    } finally {
      wait(false);
    }
  }
  if (result)
    return (
      <Review scan={result} close={close} back={() => review(undefined)} />
    );
  return (
    <>
      <fieldset className="flow min-w-0" disabled={busy}>
        {direct && (
          <>
            {field("base", "Base URL（含版本路径，如 /v1）")}
            {field("model", "视觉模型")}
            {field("key", "API Key")}
            <small>
              截图将发给所填服务。凭据保存在本机，请仅使用可信地址。
            </small>
          </>
        )}
        {mode === "locked" && (
          <label className="field">
            访问口令
            <input
              type="password"
              autoComplete="off"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
            />
          </label>
        )}
        {files.length < 3 && (
          <label className="scan-upload">
            <input
              className="sr-only"
              aria-label="选择游戏截图"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                const list = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length + list.length > 3)
                  return report(
                    "最多 3 张，还能添加 " + (3 - files.length) + " 张。",
                  );
                if (list.some((file) => !file.type.startsWith("image/")))
                  return report("请选择图片文件。");
                select([...files, ...list]);
                report("");
              }}
            />
            <ImagePlus size={34} strokeWidth={1.8} />
            <strong>点击选择游戏截图（最多 3 张）</strong>
            <small>主页、菜谱、商城或活动页均可</small>
          </label>
        )}
        {!!files.length && (
          <div className="scan-thumbs">
            {files.map((file, i) => (
              <Thumbnail
                key={i}
                file={file}
                index={i}
                remove={() => {
                  select(files.filter((_, j) => i !== j));
                  report("");
                }}
              />
            ))}
          </div>
        )}
        <button
          className="primary w-full scan-submit"
          disabled={busy || !files.length}
          onClick={recognize}
        >
          {busy ? "正在识别…" : "开始识别"}
        </button>
        {direct && (
          <button
            className="link w-full"
            onClick={() => {
              try {
                localStorage.removeItem(storage);
                update(empty);
                report("已清除识图配置");
              } catch {
                report("无法清除，请检查浏览器权限");
              }
            }}
          >
            清除本机识图配置
          </button>
        )}
      </fieldset>
      {message && <p role="alert">{message}</p>}
    </>
  );
}
