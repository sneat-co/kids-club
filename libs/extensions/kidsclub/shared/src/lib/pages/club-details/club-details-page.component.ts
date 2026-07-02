import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonIcon,
  IonNote,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/angular/standalone';
import { QRCodeComponent } from 'angularx-qrcode';
import { IRosterEntry, KIDSCLUB_SERVICE } from '@sneat/extension-kidsclub-contract';
import { RosterListComponent } from './roster-list.component';

/** Pulls a human-readable message from an HttpErrorResponse carrying IApiError. */
function extractErrorMessage(err: unknown, fallback: string): string {
  const body = (err as { error?: { message?: string } })?.error;
  return body?.message ?? fallback;
}

// Operator club-details screen: entered from the new-club create redirect and
// from the space's club list. Shows the public registration link + QR (post at
// the front desk) and the live roster. Route params (:spaceType/:spaceID
// inherited from the space shell, :clubID own) bind via component-input
// binding — see the app's main.ts withComponentInputBinding() +
// paramsInheritanceStrategy:'always'.
@Component({
  selector: 'kidsclub-club-details-page',
  templateUrl: './club-details-page.component.html',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonContent,
    IonCard,
    IonCardContent,
    IonButton,
    IonIcon,
    IonSpinner,
    IonText,
    IonNote,
    QRCodeComponent,
    RosterListComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .public-url {
      font-weight: 600;
      word-break: break-all;
    }
    .qr-wrap {
      display: flex;
      justify-content: center;
      margin-top: 1rem;
    }
  `,
})
export class ClubDetailsPageComponent implements OnInit {
  private readonly kidsclubService = inject(KIDSCLUB_SERVICE);

  readonly spaceType = input.required<string>();
  readonly spaceID = input.required<string>();
  readonly clubID = input.required<string>();

  protected readonly publicUrl = computed(
    () => `https://kids-club.app/club/${this.clubID()}`,
  );

  protected readonly copied = signal(false);

  // undefined = not loaded yet (loading); [] = loaded, no registrations
  // (empty) — the states.md "distinguish loading from empty" formula.
  protected readonly roster = signal<IRosterEntry[] | undefined>(undefined);
  protected readonly rosterError = signal<string | undefined>(undefined);

  ngOnInit(): void {
    this.kidsclubService.getRoster(this.spaceID(), this.clubID()).subscribe({
      next: (entries) => this.roster.set(entries),
      error: (err: unknown) =>
        this.rosterError.set(
          extractErrorMessage(err, 'Failed to load the roster.'),
        ),
    });
  }

  protected copyLink(): void {
    void navigator.clipboard.writeText(this.publicUrl()).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }
}
