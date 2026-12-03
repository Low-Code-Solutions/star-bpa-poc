import { PERSONAS } from '@/utils/personas';

/**
 * The text of a hand-off (docs/ui-prototype: "<message> Next step: <Persona>."): what was done, then who acts next, named as the prototype names the role. With no next persona the message
 * stands alone; a group that is not a known persona is shown as it is. The prototype's "Switch to <Persona> ›" is not built (real logins; decision of Ahsan, 3 Dec 2026, BPA-146).
 */
export function handOffMessage(message: string, nextGroup?: string): string {
  if (!nextGroup) {
    return message;
  }
  return `${message} Next step: ${PERSONAS[nextGroup]?.name ?? nextGroup}.`;
}
