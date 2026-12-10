import { asc } from "drizzle-orm";
import type { CareInstructionRepository } from "../../../domain/catalog/care-instruction";
import type { DbExecutor } from "../executor";
import { notDeleted } from "../query-helpers";
import { careInstructions } from "../schema";

export class DrizzleCareInstructionRepository implements CareInstructionRepository {
  constructor(private readonly db: DbExecutor) {}

  async listAll() {
    const rows = await this.db
      .select({
        id: careInstructions.id,
        instruction: careInstructions.instruction,
        sortOrder: careInstructions.sortOrder,
      })
      .from(careInstructions)
      .where(notDeleted(careInstructions))
      .orderBy(asc(careInstructions.sortOrder), asc(careInstructions.instruction));
    return rows;
  }
}
