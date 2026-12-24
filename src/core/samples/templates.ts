import type { LayoutKind } from "../types";

/** Blank starting points customers can download, one per supported layout. */
export const LAYOUT_TEMPLATES: Record<LayoutKind, { fileName: string; rows: string[][] }> = {
  rows: {
    fileName: "orderfold-template-one-item-per-row",
    rows: [
      [
        "Order ID",
        "Name",
        "Email",
        "Product",
        "Size",
        "Color",
        "Quantity",
        "Design",
        "Print Location",
        "Notes",
      ],
      [
        "1001",
        "John Example",
        "john@example.com",
        "Hoodie",
        "XL",
        "Black",
        "2",
        "Logo A",
        "Full Front",
        "",
      ],
      [
        "1001",
        "John Example",
        "john@example.com",
        "T-Shirt",
        "M",
        "White",
        "1",
        "Logo B",
        "Left Chest",
        "",
      ],
      [
        "1002",
        "Sarah Example",
        "sarah@example.com",
        "Hoodie",
        "S",
        "Black",
        "1",
        "Logo A",
        "Full Front",
        "Gift",
      ],
    ],
  },
  matrix: {
    fileName: "orderfold-template-size-grid",
    rows: [
      ["Product", "Brand", "Style Number", "Color", "Design", "S", "M", "L", "XL", "2XL", "Total"],
      ["T-Shirt", "Gildan", "5000", "Black", "Logo A", "4", "8", "6", "3", "2", "23"],
      ["Hoodie", "Gildan", "18500", "Navy", "Logo A", "2", "5", "3", "1", "0", "11"],
      ["Total", "", "", "", "", "6", "13", "9", "4", "2", "34"],
    ],
  },
  multi: {
    fileName: "orderfold-template-several-products",
    rows: [
      [
        "Name",
        "Email",
        "Hoodie Size",
        "Hoodie Color",
        "Shirt Size",
        "Shirt Color",
        "Hat Qty",
        "Notes",
      ],
      ["John Example", "john@example.com", "XL", "Black", "M", "White", "2", ""],
      ["Sarah Example", "sarah@example.com", "S", "Black", "S", "White", "1", ""],
    ],
  },
  roster: {
    fileName: "orderfold-template-team-roster",
    rows: [
      ["Player", "Team", "Jersey Size", "Number", "Printed Name"],
      ["John Example", "Tigers", "XL", "07", "EXAMPLE"],
      ["Sarah Example", "Tigers", "M", "12", "SARAH"],
    ],
  },
};
