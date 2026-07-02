import { NgModule } from '@angular/core';
import {
  IKidsclubAppStateService,
  KidsclubAppStateService,
} from './kidsclub-app-state.service';

// Provides the template UI-state service. The concrete ListService is no longer
// provided here — it is bound to the KIDSCLUB_SERVICE contract token by
// provideKidsclubInternal() at app bootstrap (the app is the composition root).
@NgModule({
  providers: [
    {
      provide: IKidsclubAppStateService,
      useClass: KidsclubAppStateService,
    },
  ],
})
export class KidsclubCoreServicesModule {}
