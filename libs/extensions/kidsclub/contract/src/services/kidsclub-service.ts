import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ICreateClubRequest,
  ICreateClubResponse,
  IClubPublic,
} from '../dto/club';
import {
  IRegistrationRequest,
  IRegistrationResponse,
  IRosterEntry,
} from '../dto/registration';

// IKidsclubService is the runtime-light contract the app depends on. The
// concrete implementation lives in the internal lib and is bound to the
// KIDSCLUB_SERVICE token below by provideKidsclubInternal() at bootstrap.
export interface IKidsclubService {
  createClub(
    spaceID: string,
    request: ICreateClubRequest,
  ): Observable<ICreateClubResponse>;
  getClubPublic(clubID: string): Observable<IClubPublic>;
  register(
    clubID: string,
    request: IRegistrationRequest,
  ): Observable<IRegistrationResponse>;
  getRoster(spaceID: string, clubID: string): Observable<IRosterEntry[]>;
}

export const KIDSCLUB_SERVICE = new InjectionToken<IKidsclubService>(
  'KIDSCLUB_SERVICE',
);
