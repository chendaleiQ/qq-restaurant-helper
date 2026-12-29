import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import AiScanModal, { scanMode, ScanForm } from "./AiScanModal";

afterEach(() => vi.unstubAllGlobals());

async function modeFor(response: Response) {
  vi.stubGlobal("fetch", async () => response);
  return scanMode(new AbortController().signal);
}
const close = () => {};

it("检测期间只显示连接状态", () => {
  const html = renderToStaticMarkup(<AiScanModal close={close} />);
  expect(html).toContain("正在连接识图服务");
  expect(html).not.toContain("<input");
});
it("免口令只保留选图和识别，忽略旧设置", async () => {
  const getItem = vi.fn();
  vi.stubGlobal("localStorage", { getItem });
  expect(
    await modeFor(
      Response.json({ ok: true, configured: true, passcodeRequired: false }),
    ),
  ).toBe("open");
  const html = renderToStaticMarkup(<ScanForm mode="open" close={close} />);
  expect(getItem).not.toHaveBeenCalled();
  expect(html).toContain("点击选择游戏截图（最多 3 张）");
  expect(html).toContain("开始识别");
  expect(html.match(/<input/g)).toHaveLength(1);
  expect(html).toContain('type="file"');
  expect(html).not.toMatch(/口令|代理|API Key|直连|清除|凭据/);
});
it("开启口令时仅补充口令输入框", async () => {
  expect(
    await modeFor(
      Response.json({ ok: true, configured: true, passcodeRequired: true }),
    ),
  ).toBe("locked");
  const html = renderToStaticMarkup(<ScanForm mode="locked" close={close} />);
  expect(html).toContain("访问口令");
  expect(html).not.toMatch(/API Key|代理识图地址/);
});
it("静态托管启用直连，代理异常时可重试", async () => {
  expect(await modeFor(new Response(null, { status: 404 }))).toBe("direct");
  expect(
    await modeFor(
      new Response("<html/>", { headers: { "Content-Type": "text/html" } }),
    ),
  ).toBe("direct");
  const html = renderToStaticMarkup(<ScanForm mode="direct" close={close} />);
  expect(html).toContain("API Key");
  expect(html).not.toContain("访问口令");
  expect(await modeFor(new Response(null, { status: 502 }))).toBe(
    "unavailable",
  );
  expect(await modeFor(Response.json({ ok: true, configured: false }))).toBe(
    "unavailable",
  );
});
