import { Resvg } from "@resvg/resvg-js";
import { writeFileSync } from "node:fs";
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<defs><linearGradient id="gold" x2="0.25" y2="1"><stop stop-color="#ffdb63"/><stop offset="1" stop-color="#ffa418"/></linearGradient></defs>
<rect width="512" height="512" fill="url(#gold)"/>
<g stroke="#202c3c" stroke-width="19" stroke-linecap="round" stroke-linejoin="round">
<path d="M134 299C96 185 192 142 256 142s160 43 122 157" fill="#fff9df"/>
<path d="M229 138v-13a27 27 0 0 1 54 0v13" fill="#ff9b24"/>
<path d="M91 283h330l-29 38H120z" fill="white"/>
<path d="M137 326v33q0 27 26 27h186q26 0 26-27v-33" fill="#283341"/>
<path d="M193 251v-23m63 23v-43m63 43v-66" stroke="#ef691b" stroke-width="28"/>
<path d="M161 354h190" stroke="#ffde78" stroke-width="8"/>
<path d="M194 350v8m31-8v8m85-8v8" stroke="#ffba2b" stroke-width="23"/>
</g></svg>`;
for (const [file, width] of [
  ["icon-192", 192],
  ["icon-512", 512],
  ["apple-touch-icon", 180],
]) {
  writeFileSync(
    "public/icons/" + file + ".png",
    new Resvg(svg, { fitTo: { mode: "width", value: width } }).render().asPng(),
  );
}
