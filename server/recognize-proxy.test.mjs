import { expect, it, afterEach } from "vitest";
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
    post: (images, pass = env.APP_PASSCODE, ip = "127.0.0.1") =>
      fetch(url + "recognize", {
        method: "POST",
        headers: { "X-App-Passcode": pass, "X-Real-IP": ip },
        body: JSON.stringify({ images }),
      }),
  };
}
afterEach(() => {
  server.closeAllConnections();
  server.close();
});
it("health 最小返回，错误口令和无口令拒绝", async () => {
  const { health, post } = await start();
  expect(await (await health()).json()).toEqual({
    ok: true,
    configured: true,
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
  expect((await post([sample])).status).toBe(401);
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
it("同 IP 20 次后拦截，可信代理才按转发地址分桶", async () => {
  const { post } = await start({ ...env, TRUST_PROXY: "1" });
  for (let i = 0; i < 20; i++) expect((await post([])).status).toBe(400);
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
