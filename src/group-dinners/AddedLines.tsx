// The lines of the wording 2027-06 a person has not agreed to, drawn in the place of what a sheet
// showed, so there is never a second sheet over the first. Agreeing carries on with what was asked.

import { MoreFirstLines, type MoreFirst } from '../consent/MoreFirst';
import { GROUP_DINNERS_WORDING_COPY } from './strings';

export function AddedLines({ more }: { readonly more: MoreFirst }) {
  return <MoreFirstLines more={more} words={GROUP_DINNERS_WORDING_COPY} />;
}
