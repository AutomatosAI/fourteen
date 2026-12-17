// What the owner types for a league, judged before it is sent: its name by a group name's rule
// (src/lib/typed-names.ts) and another league's code, in an invite code's shape
// (src/group/invite-code.ts). Pure.

import { codeProblem } from '../group/invite-code';
import { groupNameProblem } from '../lib/typed-names';
import { LEAGUE_OWNER_COPY } from './strings';

export function leagueNameWords(typed: string): string | undefined {
  switch (groupNameProblem(typed)) {
    case 'empty':
      return LEAGUE_OWNER_COPY.nameNeeded;
    case 'long':
      return LEAGUE_OWNER_COPY.nameTooLong;
    case 'characters':
      return LEAGUE_OWNER_COPY.nameOneLine;
    case null:
      return undefined;
  }
}

export function leagueCodeWords(typed: string): string | undefined {
  switch (codeProblem(typed)) {
    case 'short':
      return LEAGUE_OWNER_COPY.codeShort;
    case 'characters':
      return LEAGUE_OWNER_COPY.codeCharacters;
    case null:
      return undefined;
  }
}
