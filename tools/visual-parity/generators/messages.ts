import { api, both, data, type FixtureSet, ISO, list, ok } from "./lib";

const INQUIRIES = [
  {
    id: "inq-1",
    name: "Maya Anggraini",
    email: "maya@example.com",
    phone: "081234567001",
    subject: "Custom dining table",
    message: "Hello,\nCan you build a dining table for 8 people in walnut?",
    attachment: "denah.pdf",
    readAt: null,
    starredAt: null,
    repliedAt: null,
    createdAt: ISO.d,
  },
  {
    id: "inq-2",
    name: "Bagus Hartono",
    email: "bagus@example.com",
    phone: "081234567002",
    subject: "Delivery to Surabaya",
    message: "Do you deliver to Surabaya and how long does it take?",
    attachment: null,
    readAt: ISO.c,
    starredAt: ISO.c,
    repliedAt: null,
    createdAt: ISO.c,
  },
  {
    id: "inq-3",
    name: "Lina Marlina",
    email: "lina@example.com",
    phone: "081234567003",
    subject: "Warranty question",
    message: "What does the warranty cover for sofas?",
    attachment: null,
    readAt: ISO.b,
    starredAt: null,
    repliedAt: ISO.b,
    createdAt: ISO.b,
  },
];

type Inquiry = (typeof INQUIRIES)[number];

function inquiry(set: FixtureSet, i: Inquiry) {
  const attachment = i.attachment
    ? set === "old"
      ? {
          id: `att-${i.id}`,
          objectKey: `inquiry/2026/${i.attachment}`,
          storageProvider: "s3",
          bucket: "khena",
          url: `http://localhost:9000/${i.attachment}`,
        }
      : { fileName: i.attachment, mimeType: "application/pdf", sizeBytes: 90_000 }
    : null;
  return { ...i, attachment };
}

function scenario(set: FixtureSet, full: boolean) {
  const p = api(set);
  const first = INQUIRIES[0];
  if (!first) throw new Error("fixture kosong");
  const rows = full ? INQUIRIES.map((i) => inquiry(set, i)) : [];
  return {
    [`GET ${p}/inquiries`]: ok(list(rows, { limit: 20 })),
    [`GET ${p}/inquiries/:id`]: ok(data(inquiry(set, first))),
  };
}

export function generateMessages(): void {
  both("messages-full", (set) => scenario(set, true));
  both("messages-empty", (set) => scenario(set, false));
}
