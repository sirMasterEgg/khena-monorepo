import type { PermissionDto } from "@khena/shared";
import type { PermissionRepository } from "../../domain/access/permission.repository";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import type { UseCase } from "../shared/use-case";
import { toPermissionDto } from "./access.mappers";

export class ListPermissionsUseCase implements UseCase<PageQuery, Paginated<PermissionDto>> {
  readonly name = "access.permission.list";

  constructor(private readonly deps: { permissions: PermissionRepository }) {}

  async execute(input: PageQuery): Promise<Paginated<PermissionDto>> {
    const result = await this.deps.permissions.list(input);
    return { ...result, items: result.items.map(toPermissionDto) };
  }
}
