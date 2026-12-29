import { Check, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useApp, parse } from "./state";
import { dateKey as dateForBackup } from "./lib/formulas";
export function Seg({
  options,
  index,
  set,
  label,
}: {
  options: readonly string[];
  index: number;
  set: (i: number) => void;
  label: string;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o, i) => (
        <button key={o} aria-pressed={index === i} onClick={() => set(i)}>
          {o}
        </button>
      ))}
    </div>
  );
}
export function Field({
  label,
  value,
  onChange,
  min = 0,
  max = 1e12,
  decimal = false,
  clear,
}: {
  label: string;
  value: number | null;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  decimal?: boolean;
  clear?: () => void;
}) {
  const [draft, set] = useState<string | null>(null);
  return (
    <label className="field">
      {label}
      <input
        type="number"
        inputMode={decimal ? "decimal" : "numeric"}
        min={min}
        max={max}
        step={decimal ? "any" : 1}
        placeholder="待填"
        value={draft ?? value ?? ""}
        onFocus={(e) => e.target.select()}
        onBlur={() => set(null)}
        onChange={(e) => {
          const v = e.target.value;
          set(v);
          if (!v) {
            if (clear) clear();
            else onChange(min);
            return;
          }
          onChange(
            Math.min(
              max,
              Math.max(min, decimal ? Number(v) : Math.floor(Number(v))),
            ),
          );
        }}
      />
    </label>
  );
}
export function Tick({
  checked,
  toggle,
  children,
}: {
  checked: boolean;
  toggle: () => void;
  children: ReactNode;
}) {
  return (
    <button
      className="tick"
      role="checkbox"
      aria-checked={checked}
      onClick={toggle}
    >
      <i>{checked && <Check size={15} strokeWidth={3} />}</i>
      {children}
    </button>
  );
}
export function Stats({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="stats">
      {items.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
export function Sheet({
  title,
  close,
  children,
}: {
  title: ReactNode;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="flow">
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="关闭" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Backup({ done }: { done?: () => void }) {
  const { s, patch, toast } = useApp();
  const file = useRef<HTMLInputElement>(null);
  function save() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(s, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "餐厅助手-" + dateForBackup(new Date()) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return (
    <div className="pair">
      <button className="primary" onClick={save}>
        导出 JSON 备份
      </button>
      <button className="soft" onClick={() => file.current?.click()}>
        导入恢复
      </button>
      <input
        ref={file}
        type="file"
        hidden
        accept=".json,application/json"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            const data = parse(await f.text());
            if (confirm("恢复备份会覆盖当前设备的全部记录，继续吗？")) {
              patch(data);
              done?.();
              toast("已恢复备份");
            }
          } catch {
            alert("无法恢复，请选择本应用导出的有效 JSON 文件。");
          }
        }}
      />
    </div>
  );
}
export const fmt = (n: number | null, d = 2) =>
  n === null || !Number.isFinite(n) ? "—" : Number(n.toFixed(d)).toString();
export const percent = (n: number | null) =>
  n === null ? "—" : n.toFixed(2) + "%";
