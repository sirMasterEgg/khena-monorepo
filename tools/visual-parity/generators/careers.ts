import { api, both, data, type FixtureSet, ISO, list, ok } from "./lib";

const AUDIT = { createdBy: "admin:adm-1", updatedBy: "admin:adm-1" };

const DEPARTMENTS = [
  { id: "dep-1", name: "Design" },
  { id: "dep-2", name: "Operations" },
];
const EMPLOYMENT_TYPES = [
  { id: "emp-1", name: "Full-time" },
  { id: "emp-2", name: "Contract" },
];

const JOBS = [
  {
    id: "job-1",
    jobTitle: "Senior Furniture Designer",
    department: DEPARTMENTS[0],
    employmentType: EMPLOYMENT_TYPES[0],
    location: "Bandung",
    status: "open",
    roleDescription: "Design new collections from sketch to production.",
    requirements: "5+ years of furniture design experience.",
    benefits: "Health insurance and annual bonus.",
  },
  {
    id: "job-2",
    jobTitle: "Warehouse Coordinator",
    department: DEPARTMENTS[1],
    employmentType: EMPLOYMENT_TYPES[1],
    location: "Jakarta",
    status: "closed",
    roleDescription: "Coordinate inbound and outbound shipments.",
    requirements: "Experience with inventory systems.",
    benefits: null,
  },
];

function job(set: FixtureSet, j: (typeof JOBS)[number]) {
  const base = { ...j, createdAt: ISO.a, updatedAt: ISO.b };
  return set === "old" ? base : { ...base, slug: j.id, ...AUDIT };
}

const APPLICANTS = [
  {
    id: "app-1",
    name: "Rani Putri",
    email: "rani@example.com",
    jobIndex: 0,
    date: ISO.c,
    cv: "rani-cv.pdf",
  },
  {
    id: "app-2",
    name: "Doni Saputra",
    email: "doni@example.com",
    jobIndex: null,
    date: ISO.d,
    cv: null,
  },
];

function applicant(set: FixtureSet, a: (typeof APPLICANTS)[number]) {
  const j = a.jobIndex === null ? null : JOBS[a.jobIndex];
  const jobRef = j
    ? {
        id: j.id,
        jobTitle: j.jobTitle,
        department: j.department,
        employmentType: j.employmentType,
      }
    : null;
  if (set === "old") {
    return {
      id: a.id,
      name: a.name,
      email: a.email,
      jobs: jobRef,
      date: a.date,
      cv: a.cv
        ? {
            id: `cv-${a.id}`,
            objectKey: `cv/${a.cv}`,
            storageProvider: "s3",
            bucket: "khena",
            url: `http://localhost:9000/${a.cv}`,
          }
        : null,
    };
  }
  return {
    id: a.id,
    name: a.name,
    email: a.email,
    phone: "081234567890",
    description: null,
    job: jobRef,
    createdAt: a.date,
    cv: a.cv ? { fileName: a.cv, mimeType: "application/pdf", sizeBytes: 120_000 } : null,
  };
}

function jobsScenario(set: FixtureSet, full: boolean) {
  const p = api(set);
  const first = JOBS[0];
  if (!first) throw new Error("fixture kosong");
  const rows = full ? JOBS.map((j) => job(set, j)) : [];
  return {
    [`GET ${p}/jobs`]: ok(list(rows, { limit: 10 })),
    [`GET ${p}/jobs/summary`]: ok(
      data(
        set === "old"
          ? { total: full ? 2 : 0, open: full ? 1 : 0, closed: full ? 1 : 0, draft: 0 }
          : { total: full ? 2 : 0, open: full ? 1 : 0, closed: full ? 1 : 0 },
      ),
    ),
    [`GET ${p}/jobs/:id`]: ok(data(job(set, first))),
    [`GET ${p}/departments`]: ok(
      data(
        DEPARTMENTS.map((d) => (set === "old" ? { ...d, createdAt: ISO.a, updatedAt: ISO.a } : d)),
      ),
    ),
    [`GET ${p}/employment-types`]: ok(
      data(
        EMPLOYMENT_TYPES.map((d) =>
          set === "old" ? { ...d, createdAt: ISO.a, updatedAt: ISO.a } : d,
        ),
      ),
    ),
    [`GET ${p}/applicants`]: ok(
      list(full ? APPLICANTS.map((a) => applicant(set, a)) : [], { limit: 10 }),
    ),
  };
}

export function generateCareers(): void {
  both("jobs-full", (set) => jobsScenario(set, true));
  both("jobs-empty", (set) => jobsScenario(set, false));
}
