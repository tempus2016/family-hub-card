/** Where a person.* entity says someone is: `{ home, zone }`. */
export function whereIs(hass, personEntity) {
  const st = hass?.states?.[personEntity];
  if (!st || st.state === 'unknown' || st.state === 'unavailable') return { home: false, zone: null, known: false };
  if (st.state === 'home') return { home: true, zone: null, known: true };
  if (st.state === 'not_home') return { home: false, zone: null, known: true };
  // Any other state is a zone's name, already friendly.
  const zone = hass.states[`zone.${st.state}`]?.attributes?.friendly_name || st.state;
  return { home: false, zone, known: true };
}
