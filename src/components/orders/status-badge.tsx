import { Badge, type Tone } from "@/components/ui/misc";
import { STATUS_LABELS } from "@/core/documents/build";
import type { OrderStatus } from "@/core/types";

const TONE: Record<OrderStatus, Tone> = {
  draft: "neutral",
  "needs-review": "warning",
  ready: "accent",
  "in-production": "accent",
  packing: "accent",
  completed: "success",
  archived: "neutral",
};

export const StatusBadge = ({ status }: { status: OrderStatus }) => (
  <Badge tone={TONE[status]}>{STATUS_LABELS[status]}</Badge>
);
