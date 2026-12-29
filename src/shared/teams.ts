/** "Basketball Under 16" to "Basketball U16", the form used on coach screens and in headers. */
export const shortTeamName = (name: string) => name.replace(/\bUnder (\d+)\b/, 'U$1');
