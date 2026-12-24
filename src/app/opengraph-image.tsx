import { ImageResponse } from "next/og";

export const alt = "OrderFold: turn messy apparel orders into production-ready paperwork";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: "#ffffff",
        color: "#15171c",
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 40, fontWeight: 600 }}
      >
        <svg width="56" height="56" viewBox="0 0 32 32">
          <path
            fill="#2f45c5"
            fillRule="evenodd"
            d="M7 3h12l9 9v13a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm9 7.5a6.5 6.5 0 1 0 6.5 6.5A6.5 6.5 0 0 0 16 10.5Z"
          />
          <path fill="#15171c" d="M19 3l9 9h-6.5A2.5 2.5 0 0 1 19 9.5Z" />
        </svg>
        OrderFold
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 76,
          lineHeight: 1.1,
          letterSpacing: "-0.03em",
          maxWidth: 1000,
        }}
      >
        Turn messy apparel orders into production-ready paperwork.
      </div>
      <div style={{ display: "flex", fontSize: 30, color: "#5b5f6a" }}>
        Purchasing lists, production worksheets, packing slips and labels from one spreadsheet.
      </div>
    </div>,
    size,
  );
}
