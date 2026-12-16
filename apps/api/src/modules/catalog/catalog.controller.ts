import { Controller, Get, Inject, Param, Query } from "@nestjs/common";
import { ApiResponse, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Throttle } from "../../common/throttle.guard.js";
import { Public } from "../auth/auth.guard.js";
import { slugRedirect } from "./admin-catalog.schemas.js";
import { categoryNode, productDetail, productList, productQuery, storefrontCatalog, type ProductQuery } from "./catalog.schemas.js";
import { CatalogService } from "./catalog.service.js";

@ApiTags("Catalog")
@Public()
@Controller("v1")
export class CatalogController {
  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  @Get("categories")
  @ApiResponse({ status: 200, standardSchema: z.array(categoryNode) })
  categories() {
    return this.catalog.categoryTree();
  }

  @Get("storefront/catalog")
  @ApiResponse({ status: 200, standardSchema: storefrontCatalog })
  storefront() {
    return this.catalog.storefront();
  }

  /** Where an old product address now lives. 404 when the address is not a redirect or its product is not on sale. */
  @Get("storefront/products/redirect/:slug")
  @ApiResponse({ status: 200, standardSchema: slugRedirect })
  redirect(@Param("slug") slug: string) {
    return this.catalog.redirectFor(slug);
  }

  /** Full text search, trigram similarity and four facet counts per call, so it is worth capping. */
  @Throttle({ name: "search", max: 300, message: "You are searching very quickly." })
  @Get("products")
  @ApiResponse({ status: 200, standardSchema: productList })
  list(@Query({ schema: productQuery }) query: ProductQuery) {
    return this.catalog.listProducts(query);
  }

  @Get("products/:slug")
  @ApiResponse({ status: 200, standardSchema: productDetail })
  detail(@Param("slug") slug: string) {
    return this.catalog.productDetail(slug);
  }
}
