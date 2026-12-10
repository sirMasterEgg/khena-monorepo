import { generateCategories } from "./categories";
import { generateMedia } from "./media";

generateMedia();
generateCategories();
process.stdout.write("fixtures parity dibuat ulang di tools/visual-parity/fixtures\n");
