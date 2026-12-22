/**
 * Starts the account card of the home page with the municipality chosen elsewhere on the page: on the map
 * of the first screen or in the list of Centres. The card reads its fields when it is sent, so setting the
 * field is all it takes; the event tells the card to clear an error it showed there.
 */
export function chooseMunicipality(municipality: string) {
  const select = document.getElementById("hero-municipality");
  if (select instanceof HTMLSelectElement) {
    select.value = municipality;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
}
