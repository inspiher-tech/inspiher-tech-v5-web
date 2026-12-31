import { EXISTING_TEAM_DUPLICATE_EMAIL_MESSAGE } from "@/lib/registrationValidation";
import type { CheckEmailSuccessResponse } from "@/types/registration";
import { ServiceUnavailableError } from "../errors";
import type { RegistrationRepository } from "../repositories/RegistrationRepository";
import type { RegistrationValidator } from "../validators/RegistrationValidator";

export class EmailAvailabilityService {
  private readonly validator: RegistrationValidator;
  private readonly repository: RegistrationRepository;

  public constructor(
    validator: RegistrationValidator,
    repository: RegistrationRepository
  ) {
    this.validator = validator;
    this.repository = repository;
  }

  public async checkAvailability(
    rawEmail: unknown
  ): Promise<CheckEmailSuccessResponse> {
    const normalizedEmail = this.validator.validateEmailQuery(rawEmail);

    if (!this.repository.isConfigured()) {
      throw new ServiceUnavailableError(
        "Live email availability check is unavailable until database credentials are configured."
      );
    }

    const exists = await this.repository.isEmailRegistered(normalizedEmail);
    return {
      ok: true,
      available: !exists,
      message: exists
        ? EXISTING_TEAM_DUPLICATE_EMAIL_MESSAGE
        : "Email is available.",
    };
  }
}

