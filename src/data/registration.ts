import type { RegistrationMemberRole } from "@/types/registration";

export const UNIVERSITY_OPTIONS = [
  "University of Peradeniya",
  "University of Moratuwa",
  "University of Colombo School of Computing (UCSC)",
  "Sri Lanka Institute of Information Technology (SLIIT)",
  "University of Ruhuna",
  "Uva Wellassa University of Sri Lanka (UWU)",
  "Informatics Institute of Technology (IIT)",
  "Wayamba University of Sri Lanka",
  "General Sir John Kotelawala Defence University (KDU)",
  "Sabaragamuwa University of Sri Lanka",
  "Open University of Sri Lanka",
  "University of Kelaniya",
  "NSBM Green University",
  "University of Sri Jayewardenepura",
  "Sri Lanka Technology Campus (SLTC)",
  "Rajarata University of Sri Lanka",
  "University of Vavuniya",
  "University of Jaffna",
  "University of Vocational Technology (UniVotec)",
  "South Eastern University of Sri Lanka (SEUSL)",
  "National Institute of Business Management (NIBM)",
  "Colombo International Nautical and Engineering College (CINEC)",
  "Curtin University Colombo",
  "International College of Business and Technology",
  "Other",
] as const;

export type UniversityOption = (typeof UNIVERSITY_OPTIONS)[number];

export const MEMBER_ROLE_LABELS: Record<RegistrationMemberRole, string> = {
  leader: "Team Leader",
  member_01: "Member 01",
  member_02: "Member 02",
};

export const CERTIFICATE_NAME_HELPER =
  "Printed on your certificate exactly as you type it.";

export const REGISTRATION_MODAL_COPY = {
  badge: "TEAM REGISTRATION · V5.0",
  titleLead: "Build your",
  titleEm: "team.",
  sameUniversityRule: "Teams of 2 or 3, all from the same university.",
} as const;

