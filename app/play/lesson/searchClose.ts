// When the table closes a lesson's search of the far seat's deck by itself.
//
// Samuel's ability opens the far seat's deck, and the learner puts the Lost
// Soul in their Land of Bondage. A move call only sends the request, and the
// card leaves the deck in the client cache when the server answers; a close
// sent in the same tick would find the card still there, and the gate refuses
// that close. So the window never closes itself in a lesson search: the
// canvas closes the look (with its shuffle) once the table shows the card out
// of the deck. Pure, for the test.

export interface SearchCloseInput {
  /** The lesson gate; null outside a lesson. `search` is the card the step's search takes. */
  gate: { search?: string } | null | undefined;
  /** The approved request the learner's client holds, if any. */
  request: { id: string; zone: string; action: string; status: string; requesterIsMe: boolean } | null | undefined;
  /** Where the search card is now, or undefined when it is not on the table. */
  searchCardZone: string | undefined;
  /** The request already closed this way, so it is closed once only. */
  closedId: string | null;
}

export function shouldAutoCloseSearch({ gate, request, searchCardZone, closedId }: SearchCloseInput): boolean {
  if (!gate?.search || !request) return false;
  // The learner's own look through a deck; lesson 3's discard request carries an action.
  const ownLook = request.zone === 'deck' && request.action === '' && request.status === 'approved' && request.requesterIsMe;
  return ownLook && searchCardZone !== undefined && searchCardZone !== 'deck' && closedId !== request.id;
}
