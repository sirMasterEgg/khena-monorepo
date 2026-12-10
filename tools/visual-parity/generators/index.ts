import { generateCategories } from "./categories";
import { generateCollections } from "./collections";
import { generateColors } from "./colors";
import { generateMedia } from "./media";
import { generateProducts } from "./products";
import { generateStocks } from "./stocks";

generateMedia();
generateCategories();
generateColors();
generateProducts();
generateCollections();
generateStocks();
process.stdout.write("fixtures parity dibuat ulang di tools/visual-parity/fixtures\n");
