import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { TimerService } from './timer-service';

/**
 * The relax zone opens only while a break is running. Otherwise the user is
 * sent to the focus page, which says when it opens.
 */
export const relaxGuard: CanActivateFn = () =>
  inject(TimerService).relaxOpen() || inject(Router).createUrlTree(['/focus']);
