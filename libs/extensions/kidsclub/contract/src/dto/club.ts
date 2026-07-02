// Wire DTOs for club creation and the public club projection. Field names
// mirror the Go source of truth 1:1 (json tags in
// kids-club-contract/backend/dto4kidsclub/dto.go) — keep them in sync.

export interface ICreateClubRequest {
  title: string;
  venue?: string;
  consentText: string;
}

export interface ICreateClubResponse {
  id: string;
  publicPath: string;
}

export interface IClubPublic {
  id: string;
  title: string;
  venue?: string;
  consentVersion: string;
  consentText: string;
}
