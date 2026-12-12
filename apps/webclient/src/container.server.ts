// Composition root untuk SERVER COMPONENT (konten publik). TIDAK boleh diimpor dari client component.
import { env } from "./infrastructure/config/env";
import { serverHttp } from "./infrastructure/http/server-fetch";
import {
  HttpCareerListRepository,
  HttpInfoContentRepository,
} from "./infrastructure/repositories/http-info.repositories";
import { HttpNavigationRepository } from "./infrastructure/repositories/http-navigation.repository";
import {
  HttpCatalogTaxonomyRepository,
  HttpCollectionCatalogRepository,
  HttpFeaturedProductRepository,
  HttpLandingContentRepository,
  HttpProductCatalogRepository,
  HttpProductDetailRepository,
} from "./infrastructure/repositories/http-storefront.repositories";

export const containerServer = {
  config: { whatsappOrderNumber: env.whatsappOrderNumber, appUrl: env.appUrl },
  // Sengaja di luar `config`: nilai ini tidak boleh ikut terkirim sebagai props ke client component.
  revalidateSecret: env.revalidateSecret,
  navigation: new HttpNavigationRepository(serverHttp),
  productCatalog: new HttpProductCatalogRepository(serverHttp),
  taxonomy: new HttpCatalogTaxonomyRepository(serverHttp),
  collections: new HttpCollectionCatalogRepository(serverHttp),
  landing: new HttpLandingContentRepository(serverHttp),
  featuredProducts: new HttpFeaturedProductRepository(serverHttp),
  productDetail: new HttpProductDetailRepository(serverHttp),
  infoContent: new HttpInfoContentRepository(serverHttp),
  careers: new HttpCareerListRepository(serverHttp),
};
