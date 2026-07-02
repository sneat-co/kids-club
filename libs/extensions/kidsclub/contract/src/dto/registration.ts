// Wire DTOs for a child registration and the operator's roster. Field names
// mirror the Go source of truth 1:1 (json tags in
// kids-club-contract/backend/dto4kidsclub/dto.go) — keep them in sync.

export interface IChild {
  name: string;
  birthYear: number;
  gender?: 'f' | 'm';
  allergies?: string;
}

export interface IConsentAcceptance {
  version: string;
  acceptedAt: string;
  byUID: string;
}

export interface IRegistrationRequest {
  children: IChild[];
  emergencyContactName: string;
  emergencyContactPhone: string;
  pickups?: string[];
  acceptedConsentVersion: string;
}

export interface IRegistrationResponse {
  id: string;
}

export interface IRosterEntry {
  id: string;
  children: IChild[];
  emergencyContactName: string;
  emergencyContactPhone: string;
  pickups?: string[];
  consent: IConsentAcceptance;
  createdAt: string;
}
