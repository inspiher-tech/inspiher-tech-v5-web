import type {
  RegistrationApiErrorResponse,
  RegistrationFieldErrors,
} from "@/types/registration";

export type RegistrationErrorCode = RegistrationApiErrorResponse["code"];

export class RegistrationHttpError extends Error {
  public readonly statusCode: number;
  public readonly code: RegistrationErrorCode;
  public readonly fieldErrors?: RegistrationFieldErrors;
  public readonly retryAfterSeconds?: number;

  public constructor(options: {
    readonly message: string;
    readonly statusCode: number;
    readonly code: RegistrationErrorCode;
    readonly fieldErrors?: RegistrationFieldErrors;
    readonly retryAfterSeconds?: number;
  }) {
    super(options.message);
    this.name = "RegistrationHttpError";
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.fieldErrors = options.fieldErrors;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export class ValidationError extends RegistrationHttpError {
  public constructor(
    message: string,
    fieldErrors: RegistrationFieldErrors
  ) {
    super({
      message,
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors,
    });
    this.name = "ValidationError";
  }
}

export class ConflictError extends RegistrationHttpError {
  public constructor(
    message: string,
    fieldErrors?: RegistrationFieldErrors
  ) {
    super({
      message,
      statusCode: 409,
      code: "CONFLICT",
      fieldErrors,
    });
    this.name = "ConflictError";
  }
}

export class RateLimitError extends RegistrationHttpError {
  public constructor(retryAfterSeconds: number) {
    super({
      message: "Too many registration attempts. Please wait a moment and try again.",
      statusCode: 429,
      code: "RATE_LIMITED",
      retryAfterSeconds,
    });
    this.name = "RateLimitError";
  }
}

export class PayloadTooLargeError extends RegistrationHttpError {
  public constructor() {
    super({
      message: "Request payload exceeds the allowed size limit.",
      statusCode: 413,
      code: "PAYLOAD_TOO_LARGE",
    });
    this.name = "PayloadTooLargeError";
  }
}

export class ConfigurationError extends RegistrationHttpError {
  public constructor(message = "Registration service is not fully configured.") {
    super({
      message,
      statusCode: 500,
      code: "SERVER_ERROR",
    });
    this.name = "ConfigurationError";
  }
}

export class ServiceUnavailableError extends RegistrationHttpError {
  public constructor(message = "Service check temporarily unavailable.") {
    super({
      message,
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });
    this.name = "ServiceUnavailableError";
  }
}

