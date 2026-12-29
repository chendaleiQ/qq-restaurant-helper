import { expect, it, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { proxy } from "./recognize-proxy.mjs";
const env = {
  APP_PASSCODE: randomUUID(),
  UPSTREAM_API_KEY: randomUUID(),
  UPSTREAM_BASE_URL: "https://example.org/v1",
  MODEL_ID: "test",
};
const sample = "data:image/png;base64,iVBORw0KGgo=";
let server;
async function start(
  config = env,
  upstream = async () =>
    Response.json({
      choices: [
        {
          message: {
            content: '```json\n{"dishes":[],"profile":{"coins":0}}\n```',
          },
        },
      ],
    }),
) {
  server = proxy(config, upstream).listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/api/";
  return {
    health: () => fetch(url + "health"),
    post: (images, pass = env.APP_PASSCODE, ip = "127.0.0.1", origin) =>
      fetch(url + "recognize", {
        method: "POST",
        headers: {
          ...(pass && { "X-App-Passcode": pass }),
          "X-Real-IP": ip,
          ...(origin && { Origin: origin }),
        },
        body: JSON.stringify({ images }),
      }),
  };
}
afterEach(() => {
  vi.restoreAllMocks();
  server.closeAllConnections();
  server.close();
});
it("health 最小返回，错误口令和无口令拒绝", async () => {
  const { health, post } = await start();
  expect(await (await health()).json()).toEqual({
    ok: true,
    configured: true,
    passcodeRequired: true,
    model: "test",
  });
  expect((await post([], "")).status).toBe(401);
  expect((await post([], randomUUID())).status).toBe(401);
  expect(await (await post([sample])).json()).toEqual({
    dishes: [],
    profile: { coins: 0 },
    uncertain: [],
  });
});
it("空配置拒绝", async () => {
  const { health, post } = await start({});
  expect((await (await health()).json()).configured).toBe(false);
  expect((await post([sample])).status).toBe(503);
});
it("格式、数量和 6 MB 上限", async () => {
  const { post } = await start();
  for (const images of [
    [],
    Array(4).fill(sample),
    ["data:image/png;base64,YWJj"],
    ["https://example.org"],
  ])
    expect((await post(images)).status).toBe(400);
  expect((await post(["x".repeat(6 * 1024 * 1024)])).status).toBe(413);
});
it("同 IP 15 次后拦截，可信代理才按转发地址分桶", async () => {
  const { post } = await start({ ...env, TRUST_PROXY: "1" });
  for (let i = 0; i < 15; i++) expect((await post([])).status).toBe(400);
  expect((await post([])).status).toBe(429);
  expect((await post([sample], env.APP_PASSCODE, "127.0.0.2")).status).toBe(
    200,
  );
});
it("上游错误内容不回传", async () => {
  const { post } = await start(
    env,
    async () => new Response(env.UPSTREAM_API_KEY, { status: 403 }),
  );
  expect(await (await post([sample])).json()).toEqual({
    error: "upstream_rejected",
    status: 403,
  });
});
it("只为指定的 Kimi 识图请求关闭长推理", async () => {
  let body;
  const { post } = await start(
    { ...env, MODEL_ID: "kimi-k3.2-flash" },
    async (_, init) => {
      body = JSON.parse(init.body);
      return Response.json({
        choices: [{ message: { content: '{"profile":{},"dishes":[]}' } }],
      });
    },
  );
  expect((await post([sample])).status).toBe(200);
  expect(body.thinking).toEqual({ type: "disabled" });
  expect(body.messages[0].content[1].image_url.url).toBe(sample);
});
it.each(["", undefined])(
  "免口令模式 %s 允许白名单或无 Origin，拒绝其他来源",
  async (pass) => {
    const { health, post } = await start({
      ...env,
      APP_PASSCODE: pass,
      ALLOWED_ORIGINS: "https://one.example, https://two.example ",
    });
    expect(await (await health()).json()).toEqual({
      ok: true,
      configured: true,
      passcodeRequired: false,
      model: "test",
    });
    for (const origin of [
      "https://one.example.invalid",
      "null",
      "https://evil.example",
    ])
      expect((await post([sample], "", undefined, origin)).status).toBe(403);
    for (const origin of [
      undefined,
      "https://one.example",
      "https://two.example",
    ])
      expect((await post([sample], "", undefined, origin)).status).toBe(200);
  },
);
it("同 IP 滚动 10 分钟 15 次、24 小时 60 次，忽略不可信转发头", async () => {
  const { post } = await start();
  const clock = vi.spyOn(Date, "now");
  for (let batch = 0; batch < 4; batch++) {
    clock.mockReturnValue(batch * 600000);
    for (let i = 0; i < 15; i++)
      expect((await post([sample])).status).toBe(200);
    clock.mockReturnValue((batch + 1) * 600000 - 1);
    expect((await post([sample], env.APP_PASSCODE, "127.0.0.2")).status).toBe(
      429,
    );
  }
  clock.mockReturnValue(86400000 - 1);
  expect((await post([sample])).status).toBe(429);
  clock.mockReturnValue(86400000);
  expect((await post([sample])).status).toBe(200);
});
it("跨 IP 的上游预算在并发下生效，非法图片不占额度，24 小时后释放", async () => {
  const { post } = await start({
    ...env,
    TRUST_PROXY: "1",
    DAILY_GLOBAL_LIMIT: "1",
  });
  const clock = vi.spyOn(Date, "now").mockReturnValue(0);
  expect((await post([])).status).toBe(400);
  const results = await Promise.all([
    post([sample]),
    post([sample], env.APP_PASSCODE, "127.0.0.2"),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 429]);
  expect(await results.find((r) => r.status === 429).json()).toEqual({
    error: "daily_limit",
  });
  clock.mockReturnValue(86400000);
  expect((await post([sample])).status).toBe(200);
});
it("默认全站第 151 次拒绝", async () => {
  const { post } = await start({ ...env, TRUST_PROXY: "1" });
  for (let i = 0; i < 151; i++)
    expect(
      (
        await post(
          [sample],
          env.APP_PASSCODE,
          "127.0.0." + (1 + Math.floor(i / 15)),
        )
      ).status,
    ).toBe(i < 150 ? 200 : 429);
});
