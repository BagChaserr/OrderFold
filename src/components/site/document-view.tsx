import type { Block, CellValue, DocumentModel } from "@/core/documents/types";
import { cn } from "@/lib/utils";

const format = (value: CellValue) =>
  typeof value === "number" ? value.toLocaleString("en-US") : value;

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "heading":
      return (
        <div className="mt-5 mb-1.5 flex items-baseline justify-between gap-4 first:mt-0">
          <h4 className="text-sm font-semibold">{block.text}</h4>
          {block.detail && <span className="shrink-0 text-xs text-[#555]">{block.detail}</span>}
        </div>
      );
    case "facts":
      return (
        <dl className="mb-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
          {block.items.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[11px] text-[#666]">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      );
    case "table":
      return (
        <div className="relative mb-3 overflow-x-auto" tabIndex={0} role="group" aria-label="Table">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                {block.columns.map((column, index) => (
                  <th
                    key={index}
                    scope="col"
                    className={cn(
                      "border-b border-[#777] bg-[#ececec] px-1.5 py-1 text-left font-semibold whitespace-nowrap",
                      column.align === "right" && "text-right",
                      column.align === "center" && "text-center",
                    )}
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...block.rows, ...(block.foot ? [block.foot] : [])].map((row, rowIndex) => (
                <tr
                  key={rowIndex}
                  className={cn(rowIndex === block.rows.length && "font-semibold")}
                >
                  {block.columns.map((column, index) => (
                    <td
                      key={index}
                      className={cn(
                        "border-b border-[#d8d8d8] px-1.5 py-1",
                        column.strong && "font-semibold",
                        column.align === "right" && "tabular text-right",
                        column.align === "center" && "text-center",
                      )}
                    >
                      {column.kind === "check" && rowIndex < block.rows.length ? (
                        <span className="inline-block size-3 border border-[#333]" />
                      ) : (
                        format(row[index] ?? "")
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "text":
      return (
        <p
          className={cn(
            "mb-2 text-xs",
            block.tone === "muted" && "text-[#555]",
            block.tone === "strong" && "font-semibold",
          )}
        >
          {block.text}
        </p>
      );
    case "lines":
      return null;
  }
}

/** A document drawn with the page's own elements, from the same model the PDF uses. */
export function DocumentView({ model, sections = 3 }: { model: DocumentModel; sections?: number }) {
  return (
    <div className="text-[#15171c]">
      {model.kind !== "packing" && <h3 className="mb-3 text-lg font-semibold">{model.title}</h3>}
      {model.sections.slice(0, sections).map((section, index) => (
        <div
          key={index}
          className={cn(
            index > 0 && section.letterhead && "mt-4 border-t border-dashed border-[#999] pt-4",
          )}
        >
          {section.letterhead && (
            <div className="mb-3 flex justify-between gap-3 border-b border-[#bbb] pb-2">
              <h3 className="text-lg font-semibold">{section.letterhead.title}</h3>
              <p className="text-right text-xs whitespace-pre-line text-[#555]">
                {section.letterhead.right.join("\n")}
              </p>
            </div>
          )}
          {section.blocks.map((block, blockIndex) => (
            <BlockView key={blockIndex} block={block} />
          ))}
        </div>
      ))}
    </div>
  );
}
