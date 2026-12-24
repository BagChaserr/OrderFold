import type { EditableField, FieldKey } from "../types";

interface FieldInfo {
  label: string;
  help: string;
  /** Header words, compared after removing case, spaces and punctuation. */
  synonyms: string[];
}

export const FIELDS: Record<FieldKey, FieldInfo> = {
  name: {
    label: "Customer name",
    help: "Who the garment is for. Used for packing slips and labels.",
    synonyms: [
      "name", "customer", "customer name", "buyer", "full name", "recipient", "recipient name",
      "parent name", "player", "student", "student name", "employee", "employee name", "member",
      "member name", "athlete", "participant", "ordered by", "contact name", "your name", "brother",
      "sister", "client", "supporter", "donor", "attendee", "ship to name", "purchaser",
    ], // prettier-ignore
  },
  firstName: {
    label: "First name",
    help: "Joined with the last name.",
    synonyms: [
      "first name",
      "first",
      "fname",
      "given name",
      "player first name",
      "student first name",
    ],
  },
  lastName: {
    label: "Last name",
    help: "Joined with the first name.",
    synonyms: [
      "last name",
      "last",
      "lname",
      "surname",
      "family name",
      "player last name",
      "student last name",
    ],
  },
  orderRef: {
    label: "Order ID",
    help: "The order number from your store or form.",
    synonyms: [
      "order id", "order", "order number", "order no", "order num", "order ref", "invoice",
      "invoice number", "invoice no", "po", "po number", "transaction id", "submission id", "ticket",
    ], // prettier-ignore
  },
  email: {
    label: "Customer email",
    help: "Helps tell apart two people with the same name.",
    synonyms: [
      "email",
      "e mail",
      "email address",
      "customer email",
      "parent email",
      "contact email",
      "buyer email",
    ],
  },
  phone: {
    label: "Customer phone",
    help: "Helps tell apart two people with the same name.",
    synonyms: [
      "phone",
      "phone number",
      "cell",
      "mobile",
      "telephone",
      "tel",
      "customer phone",
      "parent phone",
      "cell phone",
    ],
  },
  household: {
    label: "Household",
    help: "Family or household, for packing siblings together.",
    synonyms: ["household", "family", "parent", "guardian", "parent guardian", "family name group"],
  },
  team: {
    label: "Team",
    help: "Jersey numbers are checked for repeats within a team.",
    synonyms: ["team", "team name", "squad", "division", "club"],
  },
  group: {
    label: "Group",
    help: "Class, chapter, grade or any other group.",
    synonyms: [
      "group",
      "class",
      "classroom",
      "grade",
      "homeroom",
      "teacher",
      "chapter",
      "pledge class",
      "section",
    ],
  },
  department: {
    label: "Department",
    help: "Department or office, for packing by department.",
    synonyms: ["department", "dept", "office", "branch", "cost center"],
  },
  product: {
    label: "Product",
    help: "The garment, such as T-Shirt or Hoodie.",
    synonyms: [
      "product", "item", "garment", "shirt", "apparel", "style name", "product name", "item name",
      "garment type", "item description", "product description", "description", "merch", "shirt type",
      "garment description", "article", "item ordered", "type",
    ], // prettier-ignore
  },
  brand: {
    label: "Garment brand",
    help: "The manufacturer, such as Gildan or Bella+Canvas.",
    synonyms: [
      "brand",
      "garment brand",
      "manufacturer",
      "mfg",
      "mfr",
      "mill",
      "vendor",
      "supplier",
    ],
  },
  style: {
    label: "Garment style number",
    help: "The manufacturer's style, such as 5000 or 3001.",
    synonyms: [
      "style number", "style no", "style num", "style", "garment style", "garment style number",
      "style code", "model", "model number", "blank", "blank style",
    ], // prettier-ignore
  },
  sku: {
    label: "SKU",
    help: "Your stock code.",
    synonyms: [
      "sku",
      "item code",
      "product code",
      "item sku",
      "item number",
      "item no",
      "variant sku",
    ],
  },
  color: {
    label: "Color",
    help: "The garment color.",
    synonyms: [
      "color",
      "colour",
      "shirt color",
      "garment color",
      "item color",
      "product color",
      "shirt colour",
      "garment colour",
      "colorway",
      "clr",
    ],
  },
  size: {
    label: "Size",
    help: "The garment size.",
    synonyms: [
      "size",
      "shirt size",
      "apparel size",
      "garment size",
      "sz",
      "tshirt size",
      "tee size",
      "item size",
      "adult size",
      "youth size",
      "what size",
    ],
  },
  quantity: {
    label: "Quantity",
    help: "How many of this garment. Leave unmapped if every row is one garment.",
    synonyms: [
      "qty",
      "quantity",
      "amount",
      "count",
      "quantity ordered",
      "qty ordered",
      "number of shirts",
      "how many",
      "pieces",
      "pcs",
      "units",
      "no of items",
    ],
  },
  design: {
    label: "Design",
    help: "The artwork that goes on the garment.",
    synonyms: [
      "design",
      "artwork",
      "logo",
      "print",
      "graphic",
      "art",
      "design name",
      "design 1",
      "front design",
      "decoration",
      "art name",
      "logo 1",
      "artwork 1",
    ],
  },
  method: {
    label: "Decoration method",
    help: "Screen print, embroidery, DTF and so on.",
    synonyms: [
      "decoration method",
      "method",
      "print method",
      "decoration type",
      "imprint method",
      "process",
      "method 1",
      "print type",
    ],
  },
  location: {
    label: "Print location",
    help: "Where the decoration goes, such as Left Chest.",
    synonyms: [
      "print location",
      "location",
      "placement",
      "imprint location",
      "decoration location",
      "location 1",
      "print position",
      "placement 1",
      "logo placement",
      "print location 1",
      "logo location",
    ],
  },
  design2: {
    label: "Second design",
    help: "A second decoration on the same garment.",
    synonyms: ["design 2", "second design", "back design", "logo 2", "artwork 2", "back print"],
  },
  method2: {
    label: "Second method",
    help: "How the second decoration is applied.",
    synonyms: ["method 2", "second method", "decoration method 2"],
  },
  location2: {
    label: "Second location",
    help: "Where the second decoration goes.",
    synonyms: ["location 2", "second location", "print location 2", "placement 2"],
  },
  design3: {
    label: "Third design",
    help: "A third decoration on the same garment.",
    synonyms: ["design 3", "third design", "logo 3", "sleeve design", "artwork 3"],
  },
  method3: {
    label: "Third method",
    help: "How the third decoration is applied.",
    synonyms: ["method 3", "third method", "decoration method 3"],
  },
  location3: {
    label: "Third location",
    help: "Where the third decoration goes.",
    synonyms: ["location 3", "third location", "print location 3", "placement 3"],
  },
  printedName: {
    label: "Printed name",
    help: "The name printed on the garment. Capitals and spelling are kept exactly.",
    synonyms: [
      "player name", "back name", "custom text", "printed name", "name on back", "name on jersey",
      "jersey name", "name on shirt", "personalization", "personalisation", "custom name", "nickname",
      "last name on back", "name to print", "embroidered name", "monogram", "name on garment",
    ], // prettier-ignore
  },
  number: {
    label: "Jersey number",
    help: "Kept as text, so 07 stays 07.",
    synonyms: [
      "player number",
      "jersey number",
      "back number",
      "number",
      "no",
      "num",
      "jersey no",
      "uniform number",
      "player no",
      "number on back",
    ],
  },
  notes: {
    label: "Notes",
    help: "Special instructions. Shown on production sheets.",
    synonyms: [
      "notes",
      "note",
      "comments",
      "comment",
      "special instructions",
      "instructions",
      "remarks",
      "special requests",
      "other",
    ],
  },
  paid: {
    label: "Paid status",
    help: "Shown in the order only. Not printed.",
    synonyms: ["paid", "payment status", "payment", "paid status", "paid y n", "financial status"],
  },
  pickup: {
    label: "Pickup location",
    help: "Printed on packing slips.",
    synonyms: [
      "pickup location",
      "pickup",
      "pick up",
      "pick up location",
      "delivery location",
      "distribution",
      "pickup site",
    ],
  },
  shipping: {
    label: "Shipping information",
    help: "Address or shipping method. Printed on packing slips.",
    synonyms: [
      "shipping",
      "shipping address",
      "address",
      "ship to",
      "delivery address",
      "shipping info",
      "shipping method",
      "mailing address",
    ],
  },
  rowTotal: {
    label: "Row total (checked, not imported)",
    help: "OrderFold compares this with the quantities it read.",
    synonyms: [
      "total",
      "row total",
      "total qty",
      "total quantity",
      "ttl",
      "line total",
      "totals",
      "subtotal",
      "sum",
    ],
  },
};

/** In the order the correction grid shows them: who, what to make, how to decorate it, the rest. */
// prettier-ignore
export const EDITABLE_LABELS: Record<EditableField, string> = {
  name: "Customer", product: "Product", color: "Color", size: "Size", quantity: "Qty",
  printedName: "Printed name", number: "Number", design: "Design", method: "Method",
  location: "Print location", brand: "Brand", style: "Style no.", sku: "SKU", team: "Team",
  group: "Group", department: "Department", orderRef: "Order ID", email: "Email", phone: "Phone",
  household: "Household", pickup: "Pickup", shipping: "Shipping", paid: "Paid", notes: "Notes",
};

export const LAYOUT_INFO = {
  rows: {
    label: "One item per row",
    description: "Every row is one garment line with its own size and quantity.",
  },
  matrix: {
    label: "Size grid",
    description: "Sizes run across the top and the cells hold quantities.",
  },
  multi: {
    label: "Several products per person",
    description: "One row per person, with a column such as “Hoodie Size” for each product.",
  },
  roster: {
    label: "Team roster",
    description: "One row per player with a size, a number and a printed name.",
  },
} as const;
