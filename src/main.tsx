import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef } from "react";
import {
  CalendarCheck,
  Calculator,
  BookOpen,
  FlaskConical,
  Sun,
  Moon,
  Settings2,
  RefreshCw,
} from "lucide-react";
import { Store, key, initial, load, type State } from "./state";
import { Backup, Sheet, Seg } from "./ui";
import Today from "./Today";
import Calc from "./Calc";
import Dishes from "./Dishes";
import Lab from "./Lab";
import "./style.css";
import { ProfileEditor, ScanButton } from "./components/Profile";
import Sync from "./components/Sync";
import AiScanModal from "./components/AiScanModal";
const tabs = [
  ["today", "今日", CalendarCheck, Today],
  ["calc", "精算", Calculator, Calc],
  ["dishes", "菜谱", BookOpen, Dishes],
  ["lab", "实测", FlaskConical, Lab],
] as const;
const active = () =>
  Math.max(
    0,
    tabs.findIndex((t) => "#" + t[0] === location.hash),
  );
const saved = load();
function App() {
  const [s, set] = useState(saved ?? initial),
    [index, select] = useState(active),
    [show, open] = useState(""),
    [notice, notify] = useState(""),
    [now, time] = useState(Date.now),
    [update, ready] = useState(false),
    [error, warn] = useState(!saved);
  const timer = useRef(0);
  const toast = (msg: string) => {
    notify(msg);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => notify(""), 2100);
  };
  const patch = (data: Partial<State>) => {
    if (data.version === 2) warn(false);
    set((prev) => {
      if (data.version) return { ...prev, ...data };
      if (data.profile)
        return { ...prev, ...data, balance: data.profile.tickets ?? 0 };
      if (data.balance !== undefined)
        return {
          ...prev,
          ...data,
          profile: {
            ...prev.profile,
            tickets: data.balance,
            updatedAt: Date.now(),
          },
        };
      return { ...prev, ...data };
    });
  };
  useEffect(() => {
    const onHash = () => {
      select(active());
      window.scrollTo(0, 0);
    };
    if (!tabs.some((t) => "#" + t[0] === location.hash))
      history.replaceState(null, "", "#today");
    window.addEventListener("hashchange", onHash);
    const interval = setInterval(() => time(Date.now()), 1000);
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      let controlled = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (controlled) ready(true);
        controlled = true;
      });
      navigator.serviceWorker
        .register("./sw.js")
        .catch(() => toast("离线缓存暂不可用"));
    }
    return () => {
      clearInterval(interval);
      window.removeEventListener("hashchange", onHash);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", s.dark);
  }, [s.dark]);
  useEffect(() => {
    if (!saved && error) return;
    try {
      localStorage.setItem(key, JSON.stringify(s));
      warn(false);
    } catch {
      warn(true);
    }
  }, [s, error]);
  const Page = tabs[index][3];
  return (
    <Store.Provider
      value={{
        s,
        patch,
        toast,
        now,
        openProfile: () => open("profile"),
        openScan: () => open("scan"),
      }}
    >
      <div className="shell max-w-[500px] mx-auto">
        <header>
          <div className="row">
            <h1>
              <img width="32" height="32" src="./icons/icon-192.png" alt="" />
              QQ餐厅精算助手
            </h1>
            <div className="flex">
              <button
                className="icon"
                aria-label="同步最新公开数据"
                onClick={() => open("sync")}
              >
                <RefreshCw />
              </button>
              <button
                className="icon"
                aria-label="切换主题"
                onClick={() => patch({ dark: !s.dark })}
              >
                {s.dark ? <Sun /> : <Moon />}
              </button>
              <button
                className="icon"
                aria-label="备份与安装"
                onClick={() => open("backup")}
              >
                <Settings2 />
              </button>
            </div>
          </div>
          <Seg
            options={["零氪", "微氪", "冲榜"]}
            index={s.budget}
            set={(budget) => patch({ budget })}
            label="预算档位"
          />
        </header>
        <main className="flow">
          {error && (
            <div className="danger">
              本地读写异常，请先导出备份。
              <button onClick={() => warn(false)}>重试保存当前数据</button>
            </div>
          )}
          {update && (
            <button className="primary" onClick={() => location.reload()}>
              新版已就绪，点击刷新
            </button>
          )}
          {index >= 2 && <ScanButton />}
          <Page />
          <footer>
            公开数据 {s.official.updatedAt} · 非官方工具
            <br />
            仅保存在本机浏览器，请定期导出备份
          </footer>
        </main>
        <nav>
          {tabs.map(([id, name, Icon], i) => (
            <a
              key={id}
              href={"#" + id}
              aria-current={i === index ? "page" : undefined}
            >
              <Icon size={22} />
              {name}
            </a>
          ))}
        </nav>
        {notice && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
        {show === "sync" && (
          <Sheet title="同步最新公开数据" close={() => open("")}>
            <Sync />
          </Sheet>
        )}
        {show === "profile" && <ProfileEditor close={() => open("")} />}
        {show === "scan" && <AiScanModal close={() => open("")} />}
        {show === "backup" && (
          <Sheet title="备份与安装" close={() => open("")}>
            <Backup done={() => open("")} />
            <p>
              备份包含餐厅档案、进度、菜谱、公开数据与实测记录，不含识图凭据。更换设备或添加到主屏幕前建议先导出。
            </p>
            <Sync />
            <h3>添加到主屏幕</h3>
            <p>
              iPhone · Safari
              打开本站，点分享，选「添加到主屏幕」，再点「添加」。
            </p>
            <p>
              安卓 · Chrome
              右上角菜单，选「添加到主屏幕」或「安装应用」，确认安装。
            </p>
          </Sheet>
        )}
      </div>
    </Store.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
