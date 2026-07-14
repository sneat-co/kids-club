import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  IonButton,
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
import { IClubPublic, KIDSCLUB_SERVICE } from '@sneat/extension-kidsclub-contract';

/** Pulls a human-readable message from an HttpErrorResponse carrying IApiError. */
function extractErrorMessage(err: unknown, fallback: string): string {
  const body = (err as { error?: { message?: string } })?.error;
  return body?.message ?? fallback;
}

// Public entry point of the parent flow (flows.md map):
//
//   QR code / shared link (external) ──▶ /club/:clubID (this page, PUBLIC)
//         │                                        ▲
//         │ "Register your child"                  │ replaceUrl + ?registered=1
//         ▼                                        │
//   /club/:clubID/register (AuthGuard) ─────────────┘
//
// No auth is required to view this page — getClubPublic() works
// unauthenticated (KidsclubService.getClubPublic() uses getAsAnonymous()).
// The Register button hands off to the guarded /register route; the guard
// itself (redirectToLoginIfNotSignedIn) handles the login round-trip and
// returns the visitor here via the login page's location.hash convention
// (see app.routes.ts for the verified round-trip note).
@Component({
  selector: 'kidsclub-club-public-page',
  templateUrl: './club-public-page.component.html',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardContent,
    IonButton,
    IonIcon,
    IonSpinner,
    IonText,
    IonNote,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .venue {
      color: var(--ion-color-medium);
    }
    .waiver-text {
      white-space: pre-wrap;
    }
    .waiver-text.collapsed {
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
  `,
})
export class ClubPublicPageComponent implements OnInit {
  private readonly kidsclubService = inject(KIDSCLUB_SERVICE);
  private readonly router = inject(Router);

  readonly clubID = input.required<string>();

  // Bound from `?registered=1` via withComponentInputBinding() (same
  // mechanism the route params use) — set by the register form's
  // post-submit navigate({ queryParams: { registered: 1 }, replaceUrl }).
  readonly registered = input<string>();
  protected readonly justRegistered = computed(() => !!this.registered());

  // undefined = not loaded yet (loading), per the states.md tri-state
  // formula; the not-found case surfaces through `error` too (the server's
  // 404 message is "club not found").
  protected readonly club = signal<IClubPublic | undefined>(undefined);
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly waiverExpanded = signal(false);

  ngOnInit(): void {
    this.kidsclubService.getClubPublic(this.clubID()).subscribe({
      next: (club) => this.club.set(club),
      error: (err: unknown) =>
        this.error.set(extractErrorMessage(err, 'Failed to load this club.')),
    });
  }

  protected toggleWaiver(): void {
    this.waiverExpanded.update((expanded) => !expanded);
  }

  protected goToRegister(): void {
    void this.router.navigate(['/club', this.clubID(), 'register']);
  }
}
