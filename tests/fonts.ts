import { readFileSync } from "node:fs";
import { loadFonts } from "@/core/export/font";

const read = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../public/fonts/${name}`, import.meta.url)));
export const fonts = loadFonts({
  regular: read("NotoSans-Regular.ttf"),
  bold: read("NotoSans-Bold.ttf"),
});
