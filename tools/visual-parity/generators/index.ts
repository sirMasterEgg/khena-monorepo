import { generateCategories } from "./categories";
import { generateCollections } from "./collections";
import { generateColors } from "./colors";
import { generateMedia } from "./media";
import { generateProducts } from "./products";
import { generateWebclient } from "./webclient";

generateMedia();
generateCategories();
generateColors();
generateProducts();
generateCollections();
generateWebclient();
process.stdout.write("fixtures parity dibuat ulang di tools/visual-parity/fixtures\n");
