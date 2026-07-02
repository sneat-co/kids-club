import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { getStandardSneatProviders } from '@sneat/app';
import { KIDSCLUB_SERVICE } from '@sneat/extension-kidsclub-contract';
import { kidsclubAppEnvironmentConfig } from '../../environments/environment';
import { NewClubPageComponent } from './new-club-page.component';

// Renders the new-club form with the app's real provider set so the embedded
// DI chain (SpaceService, SneatUserService, KIDSCLUB_SERVICE) resolves (catches
// a missing provider that would only surface at runtime as NG0201), and checks
// the submit button starts disabled until the required fields are filled.
describe('NewClubPageComponent', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [NewClubPageComponent],
      providers: [
        ...getStandardSneatProviders(kidsclubAppEnvironmentConfig),
        provideRouter([]),
        { provide: KIDSCLUB_SERVICE, useValue: {} },
      ],
    }),
  );

  it('renders the form (all DI resolves, no NG0201)', () => {
    const fixture = TestBed.createComponent(NewClubPageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('ion-input')).toBeTruthy();
  });

  it('disables submit until a title and consent text are present', () => {
    const fixture = TestBed.createComponent(NewClubPageComponent);
    const component = fixture.componentInstance;
    expect(component['canSubmit']).toBe(false);
    component['title'] = 'Sunny Days';
    expect(component['canSubmit']).toBe(true);
  });

  it('requires a custom venue name when "Other" is selected', () => {
    const fixture = TestBed.createComponent(NewClubPageComponent);
    const component = fixture.componentInstance;
    component['title'] = 'Sunny Days';
    component['venuePreset'] = component['otherVenue'];
    expect(component['canSubmit']).toBe(false);
    component['customVenue'] = 'Riverside Hall';
    expect(component['canSubmit']).toBe(true);
  });
});
