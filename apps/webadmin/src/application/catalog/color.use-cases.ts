import type { ColorDto, MediaFileDto } from "@khena/shared";
import { toApiHex } from "../../domain/catalog/hex-color";
import type { ColorInput, ColorListQuery, ColorRepository } from "../ports/color-repository.port";
import type { FinishRepository } from "../ports/finish-repository.port";

/** Color di kartu material type: hex tanpa "#" (bentuk form), swatch objek media. */
export interface FinishColorView {
  id: string;
  name: string;
  hexCode: string;
  swatchPhoto: MediaFileDto | null;
  notes: string | null;
}

/** "Material type" di UI = finish di API, lengkap dengan color miliknya. */
export interface FinishWithColorsView {
  id: string;
  name: string;
  colors: FinishColorView[];
}

export const listColors = (repo: ColorRepository, query: ColorListQuery) =>
  repo.list({ ...query, search: query.search?.trim() || undefined });

const PAGE_LIMIT = 100;

async function listAllColors(repo: ColorRepository): Promise<ColorDto[]> {
  const first = await repo.list({ page: 1, limit: PAGE_LIMIT });
  const all = [...first.data];
  for (let page = 2; page <= first.meta.totalPages; page++) {
    all.push(...(await repo.list({ page, limit: PAGE_LIMIT })).data);
  }
  return all;
}

export interface ColorGroupsView {
  finishes: FinishWithColorsView[];
  /** Color tanpa material type (`finish = null`). */
  unassigned: FinishColorView[];
}

function toColorView(color: ColorDto): FinishColorView {
  return {
    id: color.id,
    name: color.name,
    hexCode: color.hexCode.replace(/^#/, "").toLowerCase(),
    swatchPhoto: color.swatch,
    notes: color.notes,
  };
}

/**
 * Halaman Color menampilkan semua finish dengan color-nya. Backend memisahkan keduanya, jadi
 * keduanya diambil lalu digabung di sini.
 */
export async function listFinishesWithColors(
  finishes: FinishRepository,
  colors: ColorRepository,
): Promise<ColorGroupsView> {
  const [finishPage, allColors] = await Promise.all([
    finishes.list({ page: 1, limit: PAGE_LIMIT }),
    listAllColors(colors),
  ]);
  return {
    finishes: finishPage.data.map((finish) => ({
      id: finish.id,
      name: finish.name,
      colors: allColors.filter((color) => color.finish?.id === finish.id).map(toColorView),
    })),
    unassigned: allColors.filter((color) => color.finish === null).map(toColorView),
  };
}

export interface ColorFormValues {
  name: string;
  /** 6 digit tanpa "#". */
  hex: string;
  /** Kosong = tanpa material type. */
  finishId: string;
  swatchMediaId?: string;
  notes?: string;
}

function toInput(values: ColorFormValues): ColorInput {
  return {
    name: values.name.trim(),
    hexCode: toApiHex(values.hex),
    finishId: values.finishId || null,
    swatchMediaId: values.swatchMediaId || null,
    // Kosong = notes dikosongkan (null).
    notes: values.notes?.trim() || null,
  };
}

export const createColor = (repo: ColorRepository, values: ColorFormValues) =>
  repo.create(toInput(values));
export const updateColor = (repo: ColorRepository, id: string, values: ColorFormValues) =>
  repo.update(id, toInput(values));
export const deleteColor = (repo: ColorRepository, id: string) => repo.remove(id);

export const createFinish = (repo: FinishRepository, name: string) =>
  repo.create({ name: name.trim() });
export const deleteFinish = (repo: FinishRepository, id: string) => repo.remove(id);
