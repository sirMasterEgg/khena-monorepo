import { generateCategories } from "./categories";
import { generateColors } from "./colors";
import { generateMedia } from "./media";
import { generateProducts } from "./products";

generateMedia();
generateCategories();
generateColors();
generateProducts();
process.stdout.write("fixtures parity dibuat ulang di tools/visual-parity/fixtures\n");
