import { useState } from "react";
import { useApp } from "../state";
import { mergePublic, safeUrl } from "../lib/official";
export default function Sync() {
  const { s, patch } = useApp();
  const [url, set] = useState("./data/official-data.json"),
    [busy, wait] = useState(false),
    [status, report] = useState("");
  async function sync() {
    wait(true);
    report("");
    try {
      const res = await fetch(safeUrl(url), {
        cache: "no-cache",
        credentials: "omit",
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw Error();
      const result = mergePublic(s, await res.json());
      patch(result.patch);
      const { events, redeemCodes } = result.patch.official;
      report(
        (res.headers.get("X-Data-Source") === "cache"
          ? "网络不可用，使用缓存。"
          : "同步完成。") +
          "合并 " +
          events.length +
          " 个活动、" +
          redeemCodes.length +
          " 个兑换码、1 组价格，新增或更新 " +
          result.count +
          " 道菜。",
      );
    } catch {
      report(
        "同步失败，请检查 HTTPS 地址、网络、跨域权限和数据格式。原数据已保留。",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className="flow">
      <label className="field">
        公开 JSON 地址
        <input value={url} onChange={(e) => set(e.target.value)} />
      </label>
      <button
        className="soft w-full"
        disabled={busy || !url.trim()}
        onClick={sync}
      >
        {busy ? "正在校验…" : "同步最新公开数据"}
      </button>
      <small>
        更新于 {s.official.updatedAt} · {s.official.sourceNote}
      </small>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
