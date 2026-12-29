import { cleanResult } from "../../server/recognition.mjs";
import {
  dish,
  profileSchema,
  type Dish,
  type State,
  type UserAccountProfile,
} from "../state";

const partialDish = dish.omit({ id: true }).partial().required({ name: true });
export type Candidate = Partial<Omit<Dish, "id">> & { name: string };
export function parseScan(input: unknown) {
  const raw = cleanResult(input);
  const profile = profileSchema.partial().parse(raw.profile);
  const dishes = raw.dishes.map((d) => partialDish.parse(d));
  return { profile, dishes, uncertain: raw.uncertain as string[] };
}
export function findDish(list: Dish[], row: Candidate) {
  const hits = list.filter(
    (d) =>
      d.name === row.name &&
      (!row.cuisine || d.cuisine === row.cuisine) &&
      (!row.category || d.category === row.category),
  );
  return hits.length === 1 ? hits[0] : undefined;
}
export function applyScan(
  s: State,
  profile: Partial<UserAccountProfile>,
  rows: Candidate[],
  now: number,
) {
  const dishes = s.dishes.slice();
  const seen = new Set<string>();
  for (const row of rows) {
    const old = findDish(dishes, row);
    const result = dish.safeParse({
      level: null,
      xp: null,
      ...old,
      ...row,
      id: old?.id ?? crypto.randomUUID(),
    });
    if (!result.success)
      throw Error("请补全「" + row.name + "」的菜系、类别和利润，或取消勾选。");
    const next = result.data;
    if (seen.has(next.id))
      throw Error("「" + row.name + "」重复，请仅勾选一条。");
    seen.add(next.id);
    if (old) dishes[dishes.indexOf(old)] = next;
    else dishes.unshift(next);
  }
  const patch: Partial<State> = {};
  if (rows.length) Object.assign(patch, { dishes, cuisine: 0, category: 0 });
  if (Object.keys(profile).length)
    patch.profile = profileSchema.parse({
      ...s.profile,
      ...profile,
      updatedAt: now,
    });
  return patch;
}
export async function compress(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const factor = Math.min(
      1,
      1440 / Math.max(img.naturalWidth, img.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * factor));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * factor));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.82);
    if (!data.startsWith("data:image/jpeg;base64,")) throw Error();
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}
