import { AppError } from "../../application/shared/app-error";

/** Dibuat interceptor axios. Presentation cukup memeriksa `isAppError`. */
export class ApiError extends AppError {}
