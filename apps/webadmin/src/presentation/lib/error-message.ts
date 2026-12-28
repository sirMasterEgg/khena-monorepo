import { isAppError } from "../../application/shared/app-error";

/** Terjemahan pesan BAD_REQUEST backend yang dikenal. Pesan lain ditampilkan apa adanya. */
const BAD_REQUEST_MESSAGES: Record<string, string> = {
  "category has products": "This category still has products.",
  "color is in use": "This color is still used by product variants.",
  "room type is in use": "This room type is still used by categories.",
  "finish is in use": "This finish is still used by colors.",
  "care instruction is in use": "This care instruction is still used by products.",
  "care instruction already exists": "This care instruction already exists.",
  "invalid care instruction": "Care instruction must be 3-255 characters.",
  "base sku already exists": "This base SKU is already used by another product.",
  "sku already exists": "This variant SKU is already in use.",
  "invalid dimension": "Dimensions must be whole numbers greater than 0.",
  "role is in use": "This role is still assigned to administrators.",
  "insufficient stock": "Insufficient stock.",
  "invalid hex code": "Color code must use the #RRGGBB format.",
  "invalid slug": "Slug may only contain lowercase letters, numbers, and hyphens.",
  "invalid base sku": "Base SKU may only contain uppercase letters, numbers, and hyphens.",
  "invalid variant sku": "A variant SKU would be invalid or longer than 64 characters.",
  "invalid product name": "Enter a product name (maximum 200 characters).",
  "invalid price": "Price must be a whole number greater than 0.",
  "invalid weight": "Weight must be a whole number of grams (1-1,000,000).",
  "invalid quantity": "Invalid quantity.",
  "invalid note": "Note must be 3-500 characters.",
  "compare at price must be greater than price": "Compare-at price must be greater than the price.",
  "base sku cannot be changed": "Base SKU cannot be changed once the product has variants.",
  "product must have at least one variant": "A product must have at least one variant.",
  "published product requires a visible variant":
    "A published product needs at least one visible variant.",
  "online order has not been paid": "An unpaid online order can only be cancelled.",
  "tracking number is required to ship order":
    "A tracking number is required to mark an order as shipped.",
  "system role cannot be modified": "System roles cannot be changed or deleted.",
  "cannot delete your own account": "You cannot delete your own account.",
  "invalid email or password": "Incorrect email or password.",
  "invalid current password": "Current password is incorrect.",
  "variant does not belong to product": "This variant does not belong to the product.",
  "duplicate variant sku in request": "Variant SKUs must be unique.",
  "administrator has no login": "This administrator has no login account yet.",
  "supplier already exists": "This supplier name is already in use.",
  "supplier still has purchase orders":
    "This supplier still has purchase orders. Delete or cancel them first.",
  "received purchase order cannot be deleted": "A received purchase order cannot be deleted.",
  "invalid status transition": "That status change is not allowed.",
  "purchase order can no longer be edited": "This purchase order can no longer be edited.",
  "products must not be empty": "Purchase order items must not be empty.",
  "duplicate product in items": "A product was added more than once.",
  "invalid unit cost": "Invalid unit cost.",
  "draft must have at least one product before ordering":
    "A draft needs at least 1 item before it can be ordered.",
  "expected delivery date must not be before order date":
    "Delivery date must not be earlier than the order date.",
  "marketplace order already recorded": "A marketplace order with this ID is already recorded.",
  "order id already in use": "This order ID is already used by another channel or marketplace.",
  "marketplace order not found": "Marketplace order not found.",
  "invalid csv file": "Invalid CSV file.",
  "csv file has no rows": "The CSV file has no data rows.",
  "too many rows": "Too many CSV rows (maximum 1000).",
  "order id is too long": "Order ID is too long (maximum 30 characters).",
  "buyer name is required": "Buyer name is required.",
  "invalid marketplace": "Invalid marketplace.",
  "customer not found": "Customer not found.",
  "items must not be empty": "Items must not be empty.",
  "invalid pdf file": "The PDF file is damaged or cannot be read.",
  "catalogue file is required": "Choose a catalogue PDF first.",
};

const PREFIX_MESSAGES: [string, (rest: string) => string][] = [
  ["insufficient stock for ", (sku) => `Insufficient stock for ${sku}.`],
  ["variant sku must start with ", (prefix) => `Variant SKU must start with ${prefix}`],
  ["cannot change status from ", () => "That status change is not allowed."],
  ["unknown permission: ", (code) => `Unknown permission: ${code}`],
  ["sku not found: ", (list) => `SKU not found: ${list}`],
  [
    "revenue must be divisible by quantity for ",
    (sku) => `Revenue must be divisible by quantity for ${sku}.`,
  ],
  ["missing csv columns: ", (cols) => `Missing CSV columns: ${cols}`],
  ["product not available: ", (sku) => `Product not available: ${sku}`],
  ["order already in status ", (status) => `Order is already ${status}.`],
];

function translateBadRequest(message: string): string {
  const exact = BAD_REQUEST_MESSAGES[message];
  if (exact) return exact;
  for (const [prefix, build] of PREFIX_MESSAGES) {
    if (message.startsWith(prefix)) return build(message.slice(prefix.length));
  }
  return message;
}

/** Teks Inggris untuk notifikasi, dari `AppError.code`. Klien membedakan error lewat code, bukan teks. */
export function errorMessage(error: unknown): string {
  if (!isAppError(error)) return "Something went wrong. Please try again.";
  switch (error.code) {
    case "VALIDATION_ERROR":
      return "Invalid data. Please check your input.";
    case "UNAUTHORIZED":
      return "Your session has expired. Please sign in again.";
    case "FORBIDDEN":
      return "You do not have access to this action.";
    case "NOT_FOUND":
      return "Data not found or already deleted.";
    case "CONFLICT": {
      // Sebagian CONFLICT adalah aturan relasi ("category has products"), bukan duplikat.
      const known = BAD_REQUEST_MESSAGES[error.message];
      return known ?? `Already exists: ${error.message}`;
    }
    case "BAD_REQUEST":
      return translateBadRequest(error.message);
    case "PAYLOAD_TOO_LARGE":
      return "Maximum file size is 5 MB.";
    case "UNSUPPORTED_MEDIA_TYPE":
      return "File must be JPG, PNG, or WebP.";
    case "CAPTCHA_FAILED":
      return "We couldn't verify that you're human. Please try again.";
    case "CAPTCHA_UNAVAILABLE":
      return "The security check is unavailable. Turn off any ad blocker, or try again in a moment.";
    case "NETWORK_ERROR":
      return "Unable to connect to the server.";
    default:
      return "Something went wrong. Please try again.";
  }
}

/** Kode error untuk log (tanpa pesan). */
export function codeOf(error: unknown): string {
  return isAppError(error) ? error.code : "UNKNOWN";
}
