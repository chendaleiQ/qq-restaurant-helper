import { createServer } from "node:http";
import { createHash, timingSafeEqual, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { pathToFileURL } from "node:url";
import { cleanResult, requestBody } from "./recognition.mjs";

const digest = (s) => createHash("sha256").update(s).digest();
const maxBytes = 6 * 1024 * 1024;
const tenMinutes = 10 * 60 * 1000;
const day = 24 * 60 * 60 * 1000;
function expire(times, now) {
  while (times.length && times[0] <= now - day) times.shift();
}
function validImage(url) {
  if (typeof url !== "string") return false;
  const prefix = /^data:image\/(png|jpeg|webp);base64,/.exec(url);
  if (!prefix) return false;
  const data = url.slice(prefix[0].length);
  if (
    !data.length ||
    data.length % 4 ||
    /[^A-Za-z0-9+/=]/.test(data) ||
    /=/.test(data.slice(0, -2)) ||
    (/=.$/.test(data) && !data.endsWith("=="))
  )
    return false;
  const bytes = Buffer.from(data.slice(0, 24), "base64");
  if (prefix[1] === "png")
    return bytes.toString("hex").startsWith("89504e470d0a1a0a");
  if (prefix[1] === "jpeg") return bytes.toString("hex").startsWith("ffd8ff");
  return (
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  );
}
export function proxy(env = process.env, send = fetch) {
  const {
    UPSTREAM_BASE_URL: base,
    MODEL_ID: model,
    UPSTREAM_API_KEY: key,
    APP_PASSCODE: pass,
  } = env;
  const configured = Boolean(base && model && key);
  const origins = new Set(
    (env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  const limit = Number(env.DAILY_GLOBAL_LIMIT);
  const dailyLimit = Number.isSafeInteger(limit) && limit > 0 ? limit : 150;
  const upstreamCalls = [];
  const buckets = new Map();
  const server = createServer(async (req, res) => {
    const reply = (status, data) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    };
    const origin = req.headers.origin;
    if (origins.size && origin !== undefined && !origins.has(origin))
      return reply(403, { error: "forbidden_origin" });
    const route = req.url.split("?")[0];
    if (req.method === "GET" && route === "/api/health")
      return reply(200, {
        ok: true,
        configured,
        passcodeRequired: Boolean(pass),
        model: model || "",
      });
    if (req.method !== "POST" || route !== "/api/recognize")
      return reply(404, { error: "not_found" });
    const forwarded = req.headers["x-real-ip"];
    const ip =
      env.TRUST_PROXY === "1" &&
      typeof forwarded === "string" &&
      isIP(forwarded)
        ? forwarded
        : req.socket.remoteAddress;
    const now = Date.now();
    if (!buckets.has(ip) && buckets.size >= 16384) {
      for (const [id, times] of buckets)
        if (times.at(-1) <= now - day) buckets.delete(id);
      if (buckets.size >= 16384) return reply(429, { error: "rate_limit" });
    }
    const times = buckets.get(ip) ?? [];
    expire(times, now);
    if (
      times.length >= 60 ||
      (times.length >= 15 && times.at(-15) > now - tenMinutes)
    )
      return reply(429, { error: "rate_limit" });
    times.push(now);
    buckets.set(ip, times);
    if (
      pass &&
      !timingSafeEqual(
        digest(req.headers["x-app-passcode"] || ""),
        digest(pass),
      )
    )
      return reply(401, { error: "unauthorized" });
    if (!configured) return reply(503, { error: "unconfigured" });
    if (Number(req.headers["content-length"]) > maxBytes)
      return reply(413, { error: "too_large" });
    let images;
    try {
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > maxBytes) return reply(413, { error: "too_large" });
        chunks.push(chunk);
      }
      images = JSON.parse(Buffer.concat(chunks).toString()).images;
      if (
        !Array.isArray(images) ||
        images.length < 1 ||
        images.length > 3 ||
        !images.every(validImage)
      )
        throw Error();
    } catch {
      return reply(400, { error: "invalid_images" });
    }
    // Reserve synchronously after validation, before any concurrent upstream call.
    const started = Date.now();
    expire(upstreamCalls, started);
    if (upstreamCalls.length >= dailyLimit)
      return reply(429, { error: "daily_limit" });
    upstreamCalls.push(started);
    const signal = AbortSignal.timeout(45000);
    try {
      const response = await send(
        base.replace(/\/+$/, "") + "/chat/completions",
        {
          method: "POST",
          signal,
          redirect: "error",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + key,
            "User-Agent": "qq-restaurant-helper/2.0",
            "x-opencode-session": randomUUID(),
          },
          body: JSON.stringify({
            ...requestBody(model, images),
            // Screenshot transcription does not require a long reasoning pass.
            ...(model === "kimi-k3.2-flash"
              ? { thinking: { type: "disabled" } }
              : {}),
          }),
        },
      );
      if (!response.ok)
        return reply(502, {
          error: "upstream_rejected",
          status: response.status,
        });
      const body = await response.json();
      const content = body.choices[0].message.content;
      if (
        typeof content !== "string" ||
        content.includes(key) ||
        (pass && content.includes(pass))
      )
        throw Error();
      return reply(200, cleanResult(content));
    } catch {
      return signal.aborted
        ? reply(504, { error: "timeout" })
        : reply(502, { error: "invalid_upstream" });
    }
  });
  server.requestTimeout = 60000;
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  proxy().listen(Number(process.env.PORT || 18097), "0.0.0.0");
