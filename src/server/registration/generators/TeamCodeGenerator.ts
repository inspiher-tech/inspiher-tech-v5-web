import QRCode from "qrcode";
import type { NormalizedMemberInput } from "@/lib/registrationValidation";
import { QrTokenService } from "@/server/checkin/QrTokenService";
import type { RegistrationRepository } from "../repositories/RegistrationRepository";

export interface DerivedMemberTicket {
  readonly memberCode: string;
  readonly qrPayload: string;
  readonly qrCodeDataUrl: string;
}

export class TeamCodeGenerator {
  private readonly repository: RegistrationRepository;
  private readonly qrTokenService: QrTokenService;

  public constructor(repository: RegistrationRepository) {
    this.repository = repository;
    this.qrTokenService = new QrTokenService();
  }

  public formatSequentialCode(sequenceNumber: number): string {
    return `INSPT-${String(sequenceNumber).padStart(4, "0")}`;
  }

  public deriveMemberCode(teamCode: string, memberOrder: 1 | 2 | 3): string {
    return `${teamCode}#${memberOrder}`;
  }

  public async allocateUniqueTeamCode(): Promise<string> {
    return this.repository.allocateNextTeamCode();
  }

  public async buildTeamQrDataUrl(qrPayload: string): Promise<string> {
    return QRCode.toDataURL(qrPayload, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0f051c",
        light: "#f5ecff",
      },
    });
  }

  public async buildTeamQrTicket(options: {
    readonly appBaseUrl: string;
    readonly teamCode: string;
  }): Promise<{ readonly qrPayload: string; readonly qrCodeDataUrl: string }> {
    const qrPayload = this.qrTokenService.buildSignedTeamCheckinUrl({
      baseUrl: options.appBaseUrl,
      teamCode: options.teamCode,
    });
    const qrCodeDataUrl = await this.buildTeamQrDataUrl(qrPayload);
    return { qrPayload, qrCodeDataUrl };
  }

  public async buildMemberTicket(options: {
    readonly appBaseUrl: string;
    readonly teamCode: string;
    readonly member: NormalizedMemberInput;
  }): Promise<DerivedMemberTicket> {
    const memberCode = this.deriveMemberCode(
      options.teamCode,
      options.member.memberOrder
    );

    const qrPayload = this.qrTokenService.buildSignedCheckinUrl({
      baseUrl: options.appBaseUrl,
      memberCode,
      teamCode: options.teamCode,
      memberOrder: options.member.memberOrder,
    });

    const qrCodeDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0f051c",
        light: "#f5ecff",
      },
    });

    return {
      memberCode,
      qrPayload,
      qrCodeDataUrl,
    };
  }
}
