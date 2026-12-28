import { isAppError } from "../../application/shared/app-error";

/**
 * Terjemahan pesan BAD_REQUEST/CONFLICT backend yang dikenal. Pesan lain ditampilkan apa adanya.
 * Teks sama dengan website lama (K19: UI berbahasa Inggris).
 */
const KNOWN: Record<string, string> = {
  "phone already exists": "This phone number is already registered.",
  "email already exists": "An account with this email already exists.",
  "user already exists": "An account with this email already exists.",
  "invalid email or password": "Invalid login — check your email and password and try again.",
  "invalid current password": "Your current password is incorrect.",
  "invalid name": "Name must be between 2 and 255 characters.",
  "invalid email": "Enter a valid email address.",
  "invalid phone": "Enter a valid phone number.",
  "invalid postal code": "Postal code must be 5 digits.",
  "invalid token": "This reset link is invalid or has expired. Request a new one.",
  "password must be 8-128 characters and contain letters and numbers":
    "Password must be at least 8 characters and contain a letter and a number.",
  "only name and phone can be updated": "Only your name and phone number can be changed.",
};

function translate(message: string): string {
  const known = KNOWN[message];
  if (known) return known;
  if (message.startsWith("insufficient stock for "))
    return `Not enough stock for ${message.slice("insufficient stock for ".length)}.`;
  if (message.startsWith("product not available: "))
    return `This piece is not available: ${message.slice("product not available: ".length)}.`;
  return message;
}

const FALLBACK = "Something went wrong. Please try again.";

/** Teks Inggris untuk pesan ke pengguna, dari `AppError.code`. */
export function errorMessage(error: unknown): string {
  if (!isAppError(error)) return FALLBACK;
  switch (error.code) {
    case "VALIDATION_ERROR":
      return "Some details are not valid. Please check the form and try again.";
    case "UNAUTHORIZED":
      return translate(error.message) === error.message
        ? "Your session has expired. Please sign in again."
        : translate(error.message);
    case "NOT_FOUND":
      return "We could not find what you were looking for.";
    case "RATE_LIMITED":
      return "Too many attempts. Please try again in a moment.";
    case "CAPTCHA_FAILED":
      return "We couldn't verify that you're human. Please try again.";
    case "CAPTCHA_UNAVAILABLE":
      return "The security check is unavailable. Turn off any ad blocker, or try again in a moment.";
    case "SHIPPING_ERROR":
      return "Delivery to this postal code is not available.";
    case "PAYMENT_ERROR":
      return "We could not start the payment. Please try again.";
    case "NETWORK_ERROR":
      return "Cannot reach the server. Check your connection and try again.";
    case "BAD_REQUEST":
    case "CONFLICT":
      return translate(error.message);
    default:
      return FALLBACK;
  }
}

export function codeOf(error: unknown): string {
  return isAppError(error) ? error.code : "UNKNOWN";
}
