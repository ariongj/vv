// The addresses of one event. An event goes by the same name in every address that leads to it: its place on
// /ngjarjet and its row in the portal's Ngjarjet are both #ngjarja-<id>, so a link from the public site opens
// that event in the portal, where app/components/useModuleNavigation.ts reads the name. Pure, with no imports,
// so the pages, the calendar files and the browser share it.

/** The calendar file of every upcoming public event. */
export const CALENDAR_PATH = "/ngjarjet/kalendari.ics";

/** The name of an event in an address: ngjarja-<id>, the element id on /ngjarjet and the item in the portal. */
export function eventAnchor(id: string) {
  return `ngjarja-${id}`;
}

/** The event on the public page of events. */
export function eventPagePath(id: string) {
  return `/ngjarjet#${eventAnchor(id)}`;
}

/** The event's row in the portal, where an account registers for it and follows it. */
export function portalEventPath(id: string) {
  return `/portal#${eventAnchor(id)}`;
}

/** The calendar file of one public event, or of every upcoming public event when no id is given. */
export function calendarHref(id?: string) {
  return id ? `${CALENDAR_PATH}?ngjarja=${encodeURIComponent(id)}` : CALENDAR_PATH;
}
