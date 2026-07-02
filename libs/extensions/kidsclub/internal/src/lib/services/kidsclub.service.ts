import { Injectable, inject } from '@angular/core';
import { SneatApiService } from '@sneat/api';
import { Observable } from 'rxjs';
import {
  ICreateClubRequest,
  ICreateClubResponse,
  IClubPublic,
  IRegistrationRequest,
  IRegistrationResponse,
  IRosterEntry,
  IKidsclubService,
} from '@sneat/extension-kidsclub-contract';

// KidsclubService is the concrete IKidsclubService implementation, bound to
// KIDSCLUB_SERVICE by provideKidsclubInternal(). It is a thin wrapper over
// SneatApiService — one method per backend route, no extra behavior.
@Injectable()
export class KidsclubService implements IKidsclubService {
  private readonly sneatApiService = inject(SneatApiService);

  public createClub(
    spaceID: string,
    request: ICreateClubRequest,
  ): Observable<ICreateClubResponse> {
    return this.sneatApiService.post<ICreateClubResponse>(
      `api4kidsclub/spaces/${spaceID}/clubs`,
      request,
    );
  }

  // getClubPublic() is called from the parent-facing public registration
  // page before the visitor is authenticated, so it must not require a
  // Firebase ID token. SneatApiService.get() throws if no auth token is
  // set (see SneatApiService.errorIfNotAuthenticated()); its sibling
  // getAsAnonymous() hits the same baseUrl without that check, so we use
  // that here instead of falling back to a raw HttpClient call.
  public getClubPublic(clubID: string): Observable<IClubPublic> {
    return this.sneatApiService.getAsAnonymous<IClubPublic>(
      `api4kidsclub/clubs/${clubID}`,
    );
  }

  public register(
    clubID: string,
    request: IRegistrationRequest,
  ): Observable<IRegistrationResponse> {
    return this.sneatApiService.post<IRegistrationResponse>(
      `api4kidsclub/clubs/${clubID}/registrations`,
      request,
    );
  }

  public getRoster(
    spaceID: string,
    clubID: string,
  ): Observable<IRosterEntry[]> {
    return this.sneatApiService.get<IRosterEntry[]>(
      `api4kidsclub/spaces/${spaceID}/clubs/${clubID}/registrations`,
    );
  }
}
