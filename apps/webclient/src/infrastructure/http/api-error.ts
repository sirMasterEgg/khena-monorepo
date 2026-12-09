import { AppError } from "../../application/shared/app-error";

/** Dibuat http client. Presentation cukup memeriksa `isAppError`. */
export class ApiError extends AppError {}
