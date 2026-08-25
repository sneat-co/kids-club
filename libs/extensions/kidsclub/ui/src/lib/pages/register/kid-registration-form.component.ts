import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCheckbox,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonItemDivider,
  IonLabel,
  IonList,
  IonNote,
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import type { SegmentValue } from '@ionic/core';
import {
  IClubPublic,
  IRegistrationRequest,
  KIDSCLUB_SERVICE,
} from '@sneat/extension-kidsclub-contract';
import {
  IChildFormValue,
  IRegistrationFormModel,
  MAX_CHILDREN,
  birthYearOptions,
  emptyChild,
  emptyRegistrationForm,
  toRegistrationRequest,
  validateRegistration,
} from './kid-registration-form.model';

/** Pulls a human-readable message from an HttpErrorResponse carrying IApiError. */
function extractErrorMessage(err: unknown, fallback: string): string {
  const body = (err as { error?: { message?: string } })?.error;
  return body?.message ?? fallback;
}

function httpStatus(err: unknown): number | undefined {
  return (err as { status?: number })?.status;
}

// Registration form, entered only from the club-public page's "Register your
// child" button (via the AuthGuard login round-trip if the visitor wasn't
// signed in — see app.routes.ts). On success it hands off back to the public
// page with ?registered=1 (replaceUrl, so Back can't reopen the submitted
// form); on failure it stays here and shows the error inline — no orphan or
// silent-failure states (flows.md).
@Component({
  selector: 'kidsclub-kid-registration-form',
  templateUrl: './kid-registration-form.component.html',
  imports: [
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonContent,
    IonCard,
    IonCardContent,
    IonList,
    IonItem,
    IonInput,
    IonItemDivider,
    IonLabel,
    IonSelect,
    IonSelectOption,
    IonSegment,
    IonSegmentButton,
    IonCheckbox,
    IonButton,
    IonIcon,
    IonSpinner,
    IonText,
    IonNote,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .waiver-text {
      white-space: pre-wrap;
    }
  `,
})
export class KidRegistrationFormComponent implements OnInit {
  private readonly kidsclubService = inject(KIDSCLUB_SERVICE);
  private readonly router = inject(Router);

  readonly clubID = input.required<string>();

  // undefined = not loaded yet (states.md tri-state formula).
  protected readonly club = signal<IClubPublic | undefined>(undefined);
  protected readonly loadError = signal<string | undefined>(undefined);

  protected readonly form = signal<IRegistrationFormModel>(emptyRegistrationForm());
  protected readonly submitting = signal(false);
  protected readonly submitErrors = signal<string[]>([]);

  protected readonly maxChildren = MAX_CHILDREN;
  protected readonly birthYears = birthYearOptions();

  protected readonly canAddChild = computed(
    () => this.form().children.length < MAX_CHILDREN,
  );
  protected readonly canRemoveChild = computed(() => this.form().children.length > 1);
  protected readonly canSubmit = computed(
    () => !this.submitting() && !!this.club() && validateRegistration(this.form()).length === 0,
  );

  ngOnInit(): void {
    this.loadClub();
  }

  private loadClub(): void {
    this.club.set(undefined);
    this.loadError.set(undefined);
    this.kidsclubService.getClubPublic(this.clubID()).subscribe({
      next: (club) => this.club.set(club),
      error: (err: unknown) =>
        this.loadError.set(extractErrorMessage(err, 'Failed to load this club.')),
    });
  }

  // Used after a 409 (consent version changed) to bring in the fresh
  // consentVersion/consentText WITHOUT clearing `club` first. loadClub()'s
  // `club.set(undefined)` flips the template over to the "Loading…" card,
  // which would disappear the parent's already-filled-in form (states.md:
  // no data loss / no stranded states). The stale club — and the form —
  // stay rendered until the new value arrives; if the refresh itself fails,
  // the error is appended to submitErrors so it surfaces inline next to the
  // 409 message instead of replacing the form with an error card.
  private refreshClubInPlace(): void {
    this.kidsclubService.getClubPublic(this.clubID()).subscribe({
      next: (club) => this.club.set(club),
      error: (err: unknown) =>
        this.submitErrors.set([
          ...this.submitErrors(),
          extractErrorMessage(err, 'Failed to refresh the club details. Please try again.'),
        ]),
    });
  }

  protected addChild(): void {
    if (!this.canAddChild()) {
      return;
    }
    const current = this.form();
    this.form.set({ ...current, children: [...current.children, emptyChild()] });
  }

  protected removeChild(index: number): void {
    if (!this.canRemoveChild()) {
      return;
    }
    const current = this.form();
    this.form.set({
      ...current,
      children: current.children.filter((_, i) => i !== index),
    });
  }

  protected updateChild(index: number, patch: Partial<IChildFormValue>): void {
    const current = this.form();
    this.form.set({
      ...current,
      children: current.children.map((child, i) =>
        i === index ? { ...child, ...patch } : child,
      ),
    });
  }

  protected updateChildGender(
    index: number,
    value: SegmentValue | undefined,
  ): void {
    if (value === 'f' || value === 'm') {
      this.updateChild(index, { gender: value });
    }
  }

  protected setEmergencyContactName(value: string): void {
    this.form.set({ ...this.form(), emergencyContactName: value });
  }

  protected setEmergencyContactPhone(value: string): void {
    this.form.set({ ...this.form(), emergencyContactPhone: value });
  }

  protected addPickup(): void {
    const current = this.form();
    this.form.set({ ...current, pickups: [...current.pickups, ''] });
  }

  protected removePickup(index: number): void {
    const current = this.form();
    this.form.set({
      ...current,
      pickups: current.pickups.filter((_, i) => i !== index),
    });
  }

  protected updatePickup(index: number, value: string): void {
    const current = this.form();
    this.form.set({
      ...current,
      pickups: current.pickups.map((p, i) => (i === index ? value : p)),
    });
  }

  protected setConsentAccepted(accepted: boolean): void {
    this.form.set({ ...this.form(), consentAccepted: accepted });
  }

  protected async submit(): Promise<void> {
    const club = this.club();
    if (!club || this.submitting()) {
      return;
    }
    const errors = validateRegistration(this.form());
    if (errors.length > 0) {
      this.submitErrors.set(errors);
      return;
    }
    this.submitting.set(true);
    this.submitErrors.set([]);
    const request: IRegistrationRequest = toRegistrationRequest(this.form(), club.consentVersion);
    this.kidsclubService.register(this.clubID(), request).subscribe({
      next: () => {
        // replaceUrl: Back can't reopen the submitted form.
        void this.router.navigate(['/club', this.clubID()], {
          queryParams: { registered: 1 },
          replaceUrl: true,
        });
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        if (httpStatus(err) === 409) {
          // The club's consentVersion changed since this page loaded (or
          // since the visitor last viewed the waiver). Refresh the club IN
          // PLACE so the current consentVersion/consentText is shown, and
          // require the checkbox to be re-accepted against it — mirrors the
          // server's 409 semantics (acceptedConsentVersion mismatch). Uses
          // refreshClubInPlace() (not loadClub()) so the form and its
          // typed-in data stay visible while the refresh is in flight.
          this.submitErrors.set([
            'The consent terms were updated since you opened this form. Please review and accept the current version below.',
          ]);
          this.form.set({ ...this.form(), consentAccepted: false });
          this.refreshClubInPlace();
          return;
        }
        this.submitErrors.set([
          extractErrorMessage(err, 'Failed to submit the registration.'),
        ]);
      },
    });
  }
}
