import type { StartFreeSessionResponse } from './types';

export function getSessionMessage(response: StartFreeSessionResponse): string {
  switch (response.reason) {
    case 'already_active':
      return 'A free time session is already active.';
    case 'disabled':
      return 'Free time sessions are disabled in settings.';
    case 'no_sessions':
      return 'Not enough free time sessions are left for today.';
    case 'outside_schedule':
      return 'Free time can only start during a blocked work session.';
    case 'not_ready':
      return 'Finish setup before starting free time.';
    default:
      return 'Unable to start free time right now.';
  }
}
