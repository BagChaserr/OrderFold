"use client";

import { loadFonts, type LoadedFonts } from "@/core/export/font";
import { useAsync } from "./use-async";

export const FONT_URLS = {
  regular: "/fonts/NotoSans-Regular.ttf",
  bold: "/fonts/NotoSans-Bold.ttf",
};
let pending: Promise<LoadedFonts> | null = null;

function load(): Promise<LoadedFonts> {
  const read = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok)
      throw new Error("The label font didn't load. Check your connection and try again.");
    return new Uint8Array(await response.arrayBuffer());
  };
  pending ??= Promise.all([read(FONT_URLS.regular), read(FONT_URLS.bold)])
    .then(([regular, bold]) => loadFonts({ regular, bold }))
    .catch((error: unknown) => {
      pending = null;
      throw error;
    });
  return pending;
}

/** The document font, for laying out label previews exactly as they print. */
export const useDocumentFonts = () => useAsync(load);
