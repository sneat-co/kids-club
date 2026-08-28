import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { filter, firstValueFrom, take } from 'rxjs';
import { IonBackButton } from '@ionic/angular/ion-back-button';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonInput } from '@ionic/angular/ion-input';
import { IonItem } from '@ionic/angular/ion-item';
import { IonList } from '@ionic/angular/ion-list';
import { IonNote } from '@ionic/angular/ion-note';
import { IonSelect } from '@ionic/angular/ion-select';
import { IonSelectOption } from '@ionic/angular/ion-select-option';
import { IonSpinner } from '@ionic/angular/ion-spinner';
import { IonTextarea } from '@ionic/angular/ion-textarea';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { SneatUserService } from '@sneat/auth-core';
import { ICreateClubRequest, KIDSCLUB_SERVICE } from '@sneat/extension-kidsclub-contract';
import { SpaceService } from '@sneat/space-services';
import {
  KIDSCLUB_BUSINESS_SPACE_TYPE,
  resolveBusinessSpaceID,
} from './resolve-business-space';

const DEFAULT_CONSENT_TEXT =
  'I confirm the information above is accurate and I consent to my ' +
  "child(ren) taking part in this club's activities, including standard " +
  'first-aid care if needed. I authorize the listed pickup contact(s) to ' +
  'collect my child(ren).';

const VENUE_PRESETS = ['Community center', 'School gym', 'Park pavilion'] as const;
const OTHER_VENUE = 'Other (specify)';

/** Pulls a human-readable message from an HttpErrorResponse carrying IApiError. */
function extractErrorMessage(err: unknown, fallback: string): string {
  const body = (err as { error?: { message?: string } })?.error;
  return body?.message ?? fallback;
}

// Operator on-ramp: create a kids club. Resolves (or creates) the operator's
// business space, then creates the club in it, and hands off to the created
// club's details page — mirroring rsvp-express's new-occasion -> create-event
// hand-off, but self-contained (no separate business-space step screen: this
// page creates the space transparently on submit if none exists yet).
@Component({
  selector: 'kidsclub-new-club-page',
  templateUrl: './new-club-page.component.html',
  imports: [
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonContent,
    IonList,
    IonItem,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonNote,
    IonButton,
    IonSpinner,
  ],
  // SpaceService is @Injectable() (not providedIn:'root') — see the home
  // page's note on the same gap. This page calls createSpace() directly when
  // the operator has no business space yet, so it must provide it itself.
  providers: [SpaceService],
})
export class NewClubPageComponent {
  private readonly kidsclubService = inject(KIDSCLUB_SERVICE);
  private readonly spaceService = inject(SpaceService);
  private readonly userService = inject(SneatUserService);
  private readonly router = inject(Router);

  protected title = '';
  protected venuePreset = '';
  protected customVenue = '';
  protected consentText = DEFAULT_CONSENT_TEXT;

  protected readonly venuePresets = VENUE_PRESETS;
  protected readonly otherVenue = OTHER_VENUE;

  protected readonly submitting = signal(false);
  protected readonly error = signal<string | undefined>(undefined);

  protected get canSubmit(): boolean {
    return (
      !this.submitting() &&
      this.title.trim().length > 0 &&
      this.consentText.trim().length > 0 &&
      (this.venuePreset !== OTHER_VENUE || this.customVenue.trim().length > 0)
    );
  }

  protected async submit(): Promise<void> {
    if (!this.canSubmit) {
      return;
    }
    this.submitting.set(true);
    this.error.set(undefined);
    try {
      const userState = await firstValueFrom(
        this.userService.userState.pipe(
          filter((s) => s?.status === 'authenticated' && !!s.record),
          take(1),
        ),
      );
      let spaceID = resolveBusinessSpaceID(userState.record);
      if (!spaceID) {
        const created = await firstValueFrom(
          this.spaceService.createSpace({
            type: KIDSCLUB_BUSINESS_SPACE_TYPE,
            title: this.title.trim(),
          }),
        );
        spaceID = created.id;
      }
      const request: ICreateClubRequest = {
        title: this.title.trim(),
        consentText: this.consentText.trim(),
        ...(this.venue ? { venue: this.venue } : {}),
      };
      const club = await firstValueFrom(
        this.kidsclubService.createClub(spaceID, request),
      );
      // replaceUrl: Back skips this create form and lands on the previous
      // (non-form) screen, so it can't reopen a filled/submitted form.
      void this.router.navigate(
        ['/space', KIDSCLUB_BUSINESS_SPACE_TYPE, spaceID, 'clubs', club.id],
        { replaceUrl: true },
      );
    } catch (err) {
      this.submitting.set(false);
      this.error.set(extractErrorMessage(err, 'Failed to create the club.'));
    }
  }

  private get venue(): string {
    return this.venuePreset === OTHER_VENUE
      ? this.customVenue.trim()
      : this.venuePreset.trim();
  }
}
