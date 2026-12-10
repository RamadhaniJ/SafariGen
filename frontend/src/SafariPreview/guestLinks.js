// Two links to the same guest web page:
//  - the guest link (plain) is what guests get; each time a guest opens it, it's counted
//    ("Opened 3 times", backend Itinerary/guest_opens.py);
//  - the team link (`?team=1`) is what staff and managers open from the app; never counted.
// Signed-in team members aren't counted on the guest link either, so a wrong click doesn't count.
export const guestLink = (clientId, versionId) =>
  `${window.location.origin}/preview/safari/itinerary/${clientId}/${versionId}`;

export const teamLink = (clientId, versionId) =>
  `/preview/safari/itinerary/${clientId}/${versionId}?team=1`;

/** A random id kept by this browser, so reloads within 30 minutes count once. */
export function visitorId() {
  try {
    let id = localStorage.getItem("sg_visitor");
    if (!id) {
      id = (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9-]/g, "");
      localStorage.setItem("sg_visitor", id);
    }
    return id;
  } catch {
    return "";
  }
}

export async function copyGuestLink(clientId, versionId, toast) {
  const url = guestLink(clientId, versionId);
  try {
    await navigator.clipboard.writeText(url);
    toast?.success?.("Guest link copied. Opens by the guest are counted.");
  } catch {
    window.prompt("Copy the guest link:", url);
  }
}
