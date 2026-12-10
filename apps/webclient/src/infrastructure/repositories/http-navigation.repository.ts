import type { PublicCollectionDto, PublicRoomTypeDto } from "@khena/shared";
import type { NavigationRepository } from "../../application/ports/navigation-repository.port";
import type { NavCollection, NavigationMenu, NavRoomGroup } from "../../domain/entities/navigation";
import type { ServerHttp } from "../http/server-fetch";
import { toNavCollections, toNavRoomGroups } from "../mappers/navigation";

/** Dropdown SHOP menampilkan 3 room teratas (paginasi endpoint ini per room type). */
const ROOM_LIMIT = 3;
const COLLECTION_LIMIT = 10;
const REVALIDATE_SECONDS = 300;

export class HttpNavigationRepository implements NavigationRepository {
  private readonly http: ServerHttp;

  constructor(http: ServerHttp) {
    this.http = http;
  }

  async get(): Promise<NavigationMenu> {
    // Dua sumber ditangani terpisah: satu mati, yang lain tetap punya isi.
    const [shopGroups, collections] = await Promise.all([this.groups(), this.collections()]);
    return { shopGroups, collections };
  }

  private async groups(): Promise<NavRoomGroup[]> {
    try {
      const result = await this.http.getList<PublicRoomTypeDto>("/categories", {
        query: { page: 1, limit: ROOM_LIMIT },
        revalidateSeconds: REVALIDATE_SECONDS,
        tags: ["navigation", "categories"],
      });
      return toNavRoomGroups(result.data);
    } catch (error) {
      console.error("[navigation] gagal memuat kategori, dropdown SHOP dikosongkan", error);
      return [];
    }
  }

  private async collections(): Promise<NavCollection[]> {
    try {
      const result = await this.http.getList<PublicCollectionDto>("/collections", {
        query: { page: 1, limit: COLLECTION_LIMIT },
        revalidateSeconds: REVALIDATE_SECONDS,
        tags: ["navigation", "collections"],
      });
      return toNavCollections(result.data);
    } catch (error) {
      console.error("[navigation] gagal memuat koleksi, dropdown COLLECTION dikosongkan", error);
      return [];
    }
  }
}
