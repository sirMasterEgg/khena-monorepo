import { generateCategories } from "./categories";
import { generateCollections } from "./collections";
import { generateColors } from "./colors";
import { generateMedia } from "./media";
import { generateProducts } from "./products";
import { generatePurchasing } from "./purchasing";
import { generateStocks } from "./stocks";

generateMedia();
generateCategories();
generateColors();
generateProducts();
generateCollections();
generateStocks();
generatePurchasing();
process.stdout.write("fixtures parity dibuat ulang di tools/visual-parity/fixtures\n");
