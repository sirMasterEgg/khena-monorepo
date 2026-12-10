import { generateCategories } from "./categories";
import { generateColors } from "./colors";
import { generateMedia } from "./media";

generateMedia();
generateCategories();
generateColors();
process.stdout.write("fixtures parity dibuat ulang di tools/visual-parity/fixtures\n");
