import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  IonBadge,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
} from '@ionic/angular/standalone';
import { IRosterEntry } from '@sneat/extension-kidsclub-contract';

// Pure display component: the operator's roster, one row per registration.
// Loading/error are the parent (club-details-page)'s concern — states.md's
// "distinguish loading from empty by whether the signal is defined" pattern —
// so this only ever receives an already-loaded (possibly empty) list.
@Component({
  selector: 'kidsclub-roster-list',
  templateUrl: './roster-list.component.html',
  imports: [DatePipe, IonList, IonItem, IonLabel, IonNote, IonBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RosterListComponent {
  readonly entries = input.required<IRosterEntry[]>();
}
