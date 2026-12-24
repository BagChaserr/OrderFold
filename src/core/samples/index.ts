import type { ImportConfig, Order, OrderItem, RawSheet } from "../types";
import { detectImport } from "../build/detect";
import { createOrder } from "../order";

export interface Sample {
  id: string;
  title: string;
  business: string;
  description: string;
  layout: string;
  /** What the visitor will see OrderFold catch, or null when the sheet is clean. */
  problems: string | null;
  fileName: string;
  customer: string;
  dueInDays: number;
  rows: string[][];
  /** Column roles the detector leaves to the user, as a user would set them. */
  adjust?: (config: ImportConfig) => ImportConfig;
}

const table = (text: string): string[][] =>
  text
    .replace(/^\n|\n$/g, "")
    .split("\n")
    .map((line) => line.split("|").map((cell) => cell.trim()));

// All people, schools and companies below are invented for demonstration.

const spiritWear = table(`
Riverbend High School - Fall Spirit Wear (responses thru 9/12)|||||||
|||||||
Student Name|Parent Email|Homeroom|Hoodie Size|T-Shirt Size|Hat Qty|Pickup Location|Notes
Maya Torres|dtorres@example.com|Okafor|M|M|1|Front Office|
Liam O'Brien|kobrien@example.com|Okafor|XL|Large|0|Front Office|
Priya Raman|raman.family@example.com|Lindqvist|small|S||Gym Lobby|
Dev Raman|raman.family@example.com|Hall|Youth L|YL||Gym Lobby|pack with sister
Ethan Brooks|brooksfam@example.com|Hall|2XL|XXL|1|Front Office|
Zoë Castellano|zcast@example.com|Lindqvist||Med|2|Gym Lobby|
Noah Whitfield|whitfield@example.com|Okafor|L|||Front Office|
Ava Lindgren|lindgren@example.com|Hall|S|small|1|Gym Lobby|
Marcus Bell|mbell@example.com|Lindqvist|2 XL|2XL|1|Front Office|
Marcus Bell|mbell@example.com|Lindqvist|2 XL|2XL|1|Front Office|
Sofia Nguyen|tnguyen@example.com|Okafor|M|M|1|Gym Lobby|
Jackson Reed|jreed@example.com|Hall||||Front Office|
Chloe Park|parkhome@example.com|Lindqvist|XS|XS|1|Gym Lobby|
Owen Gallagher|gallagher5@example.com|Okafor|Lrg|L|one|Front Office|
Isabella Ruiz|iruiz@example.com|Hall|M|L|1|Gym Lobby|please no plastic bag
Henry Adler|adler@example.com|Lindqvist|XL|XL|0|Front Office|
Grace Kim|gkim@example.com|Okafor|S|M|1|Gym Lobby|
Tyler Dawson|dawson@example.com|Hall|3XL|3X|1|Front Office|
`);

const baseball = table(`
Player|Team|Jersey Size|Number|Printed Name
Caleb Foster|Hawks 10U|Youth M|07|FOSTER
Diego Marin|Hawks 10U|Youth M|12|MARÍN
Eli Watanabe|Hawks 10U|Youth L|00|WATANABE
Jonah Price|Hawks 10U|Youth S|3|PRICE
Mateo Silva|Hawks 10U|Youth L|12|SILVA
Theo Brandt|Hawks 10U|Youth M|21|BRANDT
Wyatt Cole|Hawks 10U|Youth L|9|COLE
Isaac Obi|Hawks 10U|Youth XL|15|
Lucas Hartley|Hawks 10U|Youth M|18|HARTLEY
Ben Sorensen|Hawks 10U||24|SORENSEN
Andre Whitlock|Hawks 12U|Youth L|07|WHITLOCK
Finn Delgado|Hawks 12U|Youth XL|01|DELGADO
Gabe Morrow|Hawks 12U|Adult S|5|MORROW
Hugo Lindahl|Hawks 12U|Adult S|11|LINDAHL
Kai Nakamura|Hawks 12U|Youth XL|22|NAKAMURA
Levi Okonkwo|Hawks 12U|Adult M|34|OKONKWO
Miles Pruitt|Hawks 12U|Youth L|8|PRUITT
Nico Vasquez|Hawks 12U|Adult S|19|VASQUEZ
Rory McBride|Hawks 12U|Youth XL|27|McBRIDE
Sam Teller|Hawks 12U|Adult M|40|TELLER
Coach Dana Foster|Hawks 10U|Adult XL|99|COACH
Coach Lee Morrow|Hawks 12U|Adult 2XL|98|COACH
`);

const fraternity = table(`
Name|Item|Size|Color|Qty|Design|Paid
Nate Colburn|Hoodie|L|Navy|1|Crest Back|Y
Nate Colburn|T-Shirt|L|White|2|Rush 2026|Y
Will Ashford|Hoodie|XL|Navy|1|Crest Back|Y
Jordan Pike|Hoodie|M|Navy Blue|1|Crest Back|N
Jordan Pike|tshirt|M|White|1|Rush 2026|N
Cole Brennan|T-Shirt|xl|white|1|Rush 2026|Y
Drew Santoro|Hoodie|Medium|Navy|1|Crest Back|Y
Drew Santoro|Crewneck|M|Heather Grey|1|Letters Chest|Y
Ty Hollis|Tee|L|White|3|Rush 2026|Y
Ben Archer|Crewneck|XXL|Heather Gray|1|Letters Chest|Y
Ben Archer|Hoodie|2XL|Navy|1|Crest Back|Y
Max Feldman|Hoodie|L|Nvy|1|Crest Bakc|Y
Max Feldman|T-Shirt|L|White|1|Rush 2026|Y
Evan Lowe|Crewneck|L|Heather Grey|-1|Letters Chest|refund
Ryan Castillo|T-Shirt|S|White|1.5|Rush 2026|Y
Ryan Castillo|Hoodie|S|Navy|1|Crest Back|Y
Pete Vance|Crewneck|XL|Heather Grey|1|Letters Chest|Y
Alex Dorsey|T-Shirt|M|White|2|Rush 2026|N
`);

const corporate = table(`
Product|Brand|Style Number|Color|S|M|L|XL|2XL|3XL|Total
Polo|Port Authority|K500|Black|6|14|18|11|5|2|56
Polo|Port Authority|K500|Royal|4|9|12|8|3|0|36
Quarter-Zip|Sport-Tek|ST253|Charcoal|3|8|10|7|2|1|31
T-Shirt|Gildan|5000|Safety Green|0|6|15|14|8|4|47
Total||||13|37|55|40|18|7|170
`);

const fundraiser = table(`
Order #|Customer Name|Email|Product|Size|Color|Qty|Design|Pickup Location
1041|Amara Okoye|amara@example.com|T-Shirt|M|Coral|2|Walk for Willow|Main St Church
1042|Ben Fischer|bfischer@example.com|T-Shirt|L|Coral|1|Walk for Willow|Main St Church
1042|Ben Fischer|bfischer@example.com|T-Shirt|YM|Coral|2|Walk for Willow|Main St Church
1043|Carla Jimenez|carlaj@example.com|T-Shirt|S|Coral|1|Walk for Willow|Community Center
1044|Dana White|dwhite@example.com|T-Shirt|XL|Coral|1|Walk for Willow|Community Center
1044|Dana White|dwhite@example.com|T-Shirt|M|Coral|1|Walk for Willow|Community Center
1045|Elena Petrov|epetrov@example.com|T-Shirt|2XL|Coral|1|Walk for Willow|Main St Church
1046|Frank Mbeki|frank.m@example.com|T-Shirt|L|Coral|4|Walk for Willow|Community Center
1047|Gina Rossi|grossi@example.com|T-Shirt|YS|Coral|2|Walk for Willow|Main St Church
1047|Gina Rossi|grossi@example.com|T-Shirt|M|Coral|1|Walk for Willow|Main St Church
1048|John Smith|jsmith.oak@example.com|T-Shirt|L|Coral|1|Walk for Willow|Main St Church
1049|Hana Sato|hsato@example.com|T-Shirt|S|Coral|2|Walk for Willow|Community Center
1050|Ivan Horvat|ihorvat@example.com|T-Shirt|XL|Coral|2|Walk for Willow|Main St Church
1051|John Smith|john.smith88@example.com|T-Shirt|2XL|Coral|1|Walk for Willow|Community Center
1052|Kelly Byrne|kbyrne@example.com|T-Shirt|YL|Coral|3|Walk for Willow|Community Center
1053|Luis Ortega|lortega@example.com|T-Shirt|M|Coral|1|Walk for Willow|Main St Church
`);

const embroidery = table(`
Order #|Customer|Garment|Brand|Style Number|Color|Size|Qty|Logo|Decoration Method|Placement|Back Design|Method 2|Location 2|Special Instructions
E-201|Harbor Dental|Polo|Port Authority|K500|White|M|4|Harbor Tooth|Embroidery|Left Chest|||||
E-201|Harbor Dental|Polo|Port Authority|K500|White|L|3|Harbor Tooth|Embroidery|Left Chest||||Thread 1147 on the wave
E-201|Harbor Dental|Scrub Top|Cherokee|4700|Navy|M|6|Harbor Tooth|Embroidery|Left Chest||||
E-202|Pine & Post Builders|Work Jacket|Carhartt|J140|Brown|L|5|Pine Mark|Embroidery|Left Chest|Pine Full Back|Embroidery|Full Back|
E-202|Pine & Post Builders|Work Jacket|Carhartt|J140|Brown|XL|7|Pine Mark|Embroidery|Left Chest|Pine Full Back|Embroidery|Full Back|
E-202|Pine & Post Builders|Work Jacket|Carhartt|J140|Brown|2XLT|2|Pine Mark|Embroidery|Left Chest|Pine Full Back|Embroidery|Full Back|Tall sizes, check hoop position
E-202|Pine & Post Builders|Cap|Richardson|112|Charcoal/White|OSFA|14|Pine Mark|Embroidery|Front||||
E-203|Lakeside Rowing Club|Quarter-Zip|Sport-Tek|ST253|Charcoal|S|3|Oars Crest|Embroidery|Left Chest|LAKESIDE|Heat Transfer|Upper Back|
E-203|Lakeside Rowing Club|Quarter-Zip|Sport-Tek|ST253|Charcoal|M|6|Oars Crest|Embroidery|Left Chest|LAKESIDE|Heat Transfer|Upper Back|
E-203|Lakeside Rowing Club|Quarter-Zip|Sport-Tek|ST253|Charcoal|L|5|Oars Crest|Embroidery|Left Chest|LAKESIDE|Heat Transfer|Upper Back|
`);

const withDefaults = (defaults: ImportConfig["defaults"]) => (config: ImportConfig) => ({
  ...config,
  defaults: { ...config.defaults, ...defaults },
});

export const SAMPLES: Sample[] = [
  {
    id: "spirit-wear",
    title: "High school spirit wear",
    business: "School merchandise",
    description: "Form responses with a column for each product.",
    layout: "Several products per person",
    problems:
      "A repeated response, an unclear size, a word where a number should be and a student who ordered nothing",
    fileName: "Riverbend Spirit Wear.csv",
    customer: "Riverbend High School",
    dueInDays: 21,
    rows: spiritWear,
    adjust: withDefaults({ design: "Riverbend Otters" }),
  },
  {
    id: "youth-baseball",
    title: "Youth baseball uniforms",
    business: "Team uniforms",
    description: "Two teams with jersey names and numbers.",
    layout: "Team roster",
    problems: "Two players with number 12, a missing size and a missing name",
    fileName: "Hawks Baseball Roster.csv",
    customer: "Hawks Youth Baseball",
    dueInDays: 14,
    rows: baseball,
    adjust: withDefaults({ color: "Royal", design: "Hawks Script" }),
  },
  {
    id: "fraternity",
    title: "Fraternity merchandise",
    business: "Greek merchandise",
    description: "A shared sheet that many people typed into.",
    layout: "One item per row",
    problems: "Mixed spellings, a typo in a design name, a refund and a quantity of 1.5",
    fileName: "Chapter Merch Orders.csv",
    customer: "Kappa Delta Phi Chapter",
    dueInDays: 18,
    rows: fraternity,
  },
  {
    id: "corporate",
    title: "Corporate employee apparel",
    business: "Company uniforms",
    description: "A size grid with totals, ready to buy from.",
    layout: "Size grid",
    problems: null,
    fileName: "Northgate Uniform Order.csv",
    customer: "Northgate Logistics",
    dueInDays: 30,
    rows: corporate,
    adjust: withDefaults({
      design: "Northgate Arrow",
      method: "Embroidery",
      location: "Left Chest",
    }),
  },
  {
    id: "fundraiser",
    title: "Fundraising event shirts",
    business: "Fundraisers",
    description: "Store orders with two pickup locations.",
    layout: "One item per row",
    problems: "Two different customers called John Smith",
    fileName: "Walk for Willow Orders.csv",
    customer: "Willow Foundation",
    dueInDays: 10,
    rows: fundraiser,
  },
  {
    id: "embroidery",
    title: "Custom embroidery orders",
    business: "Embroidery",
    description: "Several clients, with some garments decorated twice.",
    layout: "One item per row",
    problems: null,
    fileName: "Embroidery Jobs.csv",
    customer: "",
    dueInDays: 12,
    rows: embroidery,
  },
];

export const findSample = (id: string): Sample | undefined =>
  SAMPLES.find((sample) => sample.id === id);

export const rowsToSheet = (name: string, rows: string[][]): RawSheet => ({
  name,
  rows: rows.map((row) => row.map((text) => ({ text }))),
});

export function sampleImport(sample: Sample): { sheet: RawSheet; config: ImportConfig } {
  const sheet = rowsToSheet(sample.fileName, sample.rows);
  const detected = detectImport(sheet).config;
  return { sheet, config: sample.adjust ? sample.adjust(detected) : detected };
}

export function createSampleOrder(
  sample: Sample,
  options: { id?: string; now?: Date } = {},
): Order {
  const now = options.now ?? new Date();
  const due = new Date(now.getTime() + sample.dueInDays * 86_400_000);
  const { sheet, config } = sampleImport(sample);
  return createOrder({
    sheet,
    config,
    name: sample.title,
    sourceName: sample.fileName,
    customer: sample.customer,
    dueDate: due.toISOString().slice(0, 10),
    sampleId: sample.id,
    id: options.id,
    now,
  });
}

/**
 * Whether an order really is one of the built-in samples, so it can be exported without a plan.
 * Sizes, quantities and spellings may be corrected and a few lines added. The source rows, people,
 * products and colors have to be the sample's, or a real order could be dressed up as a sample.
 */
export function isGenuineSample(order: Order): boolean {
  const sample = order.sampleId ? findSample(order.sampleId) : undefined;
  if (!order.isSample || !sample) return false;
  const original = createSampleOrder(sample).items;
  const byId = new Map(original.map((item) => [item.id, item]));
  const values = (field: "name" | "product" | "color") =>
    new Set(["", ...original.map((item) => item[field].toLowerCase())]);
  const [names, products, colors] = [values("name"), values("product"), values("color")];
  const sameSource = (item: OrderItem) => {
    const source = byId.get(item.id);
    if (!source) return item.sourceRow === null && Object.keys(item.raw).length === 0;
    const keys = Object.keys(source.raw);
    return (
      item.sourceRow === source.sourceRow &&
      Object.keys(item.raw).length === keys.length &&
      keys.every((key) => item.raw[key] === source.raw[key])
    );
  };
  const garments = (items: OrderItem[]) =>
    items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
  return (
    order.items.length > 0 &&
    new Set(order.items.map((item) => item.id)).size === order.items.length &&
    order.items.length <= original.length + 5 &&
    garments(order.items) <= garments(original) * 2 + 20 &&
    order.items.every(
      (item) =>
        sameSource(item) &&
        names.has(item.name.toLowerCase()) &&
        products.has(item.product.toLowerCase()) &&
        colors.has(item.color.toLowerCase()),
    )
  );
}
