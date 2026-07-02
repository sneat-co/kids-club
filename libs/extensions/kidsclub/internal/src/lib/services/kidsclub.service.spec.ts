import { TestBed } from '@angular/core/testing';
import { SneatApiService } from '@sneat/api';
import { of } from 'rxjs';
import { describe, it, expect, beforeEach, vi, Mock } from 'vitest';
import {
  ICreateClubRequest,
  ICreateClubResponse,
  IClubPublic,
  IRegistrationRequest,
  IRegistrationResponse,
  IRosterEntry,
} from '@sneat/extension-kidsclub-contract';
import { KidsclubService } from './kidsclub.service';

describe('KidsclubService', () => {
  let service: KidsclubService;
  let sneatApiServiceMock: {
    post: Mock;
    get: Mock;
    getAsAnonymous: Mock;
  };

  beforeEach(() => {
    sneatApiServiceMock = {
      post: vi.fn(),
      get: vi.fn(),
      getAsAnonymous: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        KidsclubService,
        { provide: SneatApiService, useValue: sneatApiServiceMock },
      ],
    });
    service = TestBed.inject(KidsclubService);
  });

  it('createClub() posts to api4kidsclub/spaces/{spaceID}/clubs and returns the response', () => {
    const request: ICreateClubRequest = {
      title: 'Sunny Kids',
      consentText: 'I consent',
    };
    const response: ICreateClubResponse = { id: 'c1', publicPath: '/c/c1' };
    sneatApiServiceMock.post.mockReturnValue(of(response));

    let result: ICreateClubResponse | undefined;
    service.createClub('s1', request).subscribe((r) => (result = r));

    expect(sneatApiServiceMock.post).toHaveBeenCalledWith(
      'api4kidsclub/spaces/s1/clubs',
      request,
    );
    expect(result).toEqual(response);
  });

  it('getClubPublic() gets api4kidsclub/clubs/{clubID} anonymously and returns the response', () => {
    const response: IClubPublic = {
      id: 'c1',
      title: 'Sunny Kids',
      consentVersion: 'v1',
      consentText: 'I consent',
    };
    sneatApiServiceMock.getAsAnonymous.mockReturnValue(of(response));

    let result: IClubPublic | undefined;
    service.getClubPublic('c1').subscribe((r) => (result = r));

    expect(sneatApiServiceMock.getAsAnonymous).toHaveBeenCalledWith(
      'api4kidsclub/clubs/c1',
    );
    expect(sneatApiServiceMock.get).not.toHaveBeenCalled();
    expect(result).toEqual(response);
  });

  it('register() posts to api4kidsclub/clubs/{clubID}/registrations and returns the response', () => {
    const request: IRegistrationRequest = {
      children: [{ name: 'Kid', birthYear: 2018 }],
      emergencyContactName: 'Parent',
      emergencyContactPhone: '+1234567890',
      acceptedConsentVersion: 'v1',
    };
    const response: IRegistrationResponse = { id: 'r1' };
    sneatApiServiceMock.post.mockReturnValue(of(response));

    let result: IRegistrationResponse | undefined;
    service.register('c1', request).subscribe((r) => (result = r));

    expect(sneatApiServiceMock.post).toHaveBeenCalledWith(
      'api4kidsclub/clubs/c1/registrations',
      request,
    );
    expect(result).toEqual(response);
  });

  it('getRoster() gets api4kidsclub/spaces/{spaceID}/clubs/{clubID}/registrations and returns the roster', () => {
    const response: IRosterEntry[] = [
      {
        id: 'r1',
        children: [{ name: 'Kid', birthYear: 2018 }],
        emergencyContactName: 'Parent',
        emergencyContactPhone: '+1234567890',
        consent: { version: 'v1', acceptedAt: '2026-01-01', byUID: 'u1' },
        createdAt: '2026-01-01',
      },
    ];
    sneatApiServiceMock.get.mockReturnValue(of(response));

    let result: IRosterEntry[] | undefined;
    service.getRoster('s1', 'c1').subscribe((r) => (result = r));

    expect(sneatApiServiceMock.get).toHaveBeenCalledWith(
      'api4kidsclub/spaces/s1/clubs/c1/registrations',
    );
    expect(result).toEqual(response);
  });
});
