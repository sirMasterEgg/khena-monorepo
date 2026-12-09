import type { ColorInput, ColorListQuery, ColorRepository } from "../ports/color-repository.port";

export const listColors = (repo: ColorRepository, query: ColorListQuery) =>
  repo.list({ ...query, search: query.search?.trim() || undefined });

const normalize = (input: ColorInput): ColorInput => ({
  name: input.name.trim(),
  hexCode: input.hexCode.trim().toUpperCase(),
});

export const createColor = (repo: ColorRepository, input: ColorInput) =>
  repo.create(normalize(input));
export const updateColor = (repo: ColorRepository, id: string, input: ColorInput) =>
  repo.update(id, normalize(input));
export const deleteColor = (repo: ColorRepository, id: string) => repo.remove(id);
