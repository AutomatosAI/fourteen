// The invite route's one parameter (app/invite/[code].tsx): the code as the link carried it, or ''
// when the router hands over none or several. Pure.

export function codeParam(params: Readonly<Record<string, string | string[] | undefined>>): string {
  const code = params['code'];
  return typeof code === 'string' ? code : '';
}
