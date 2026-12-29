import { officialSchema, type State } from "../state";

export function mergePublic(state: State, input: unknown) {
  const official = officialSchema.parse(input);
  const prior = new Map(state.official.dishes.map((d) => [d.id, d]));
  const next = new Map(official.dishes.map((d) => [d.id, d]));
  let count = 0;
  const dishes = state.dishes.map((d) => {
    const fresh = next.get(d.id);
    next.delete(d.id);
    // Only update untouched public rows. Manual edits take precedence.
    if (!fresh || JSON.stringify(prior.get(d.id)) !== JSON.stringify(d))
      return d;
    if (JSON.stringify(fresh) !== JSON.stringify(d)) count++;
    return fresh;
  });
  for (const d of next.values()) {
    if (
      !dishes.some(
        (x) =>
          x.name === d.name &&
          x.category === d.category &&
          x.cuisine === d.cuisine,
      )
    ) {
      dishes.push(d);
      count++;
    }
  }
  return { patch: { official, dishes }, count };
}
export function safeUrl(input: string) {
  const url = new URL(input, location.href);
  if (
    url.username ||
    url.password ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      ))
  )
    throw Error("请使用 HTTPS 地址");
  return url;
}
