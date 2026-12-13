// The name (docs/api.md PUT /v1/me/name): the rule is src/lib/typed-names.ts, held to the server's
// own cases there; here, the step's call.

import { describe, expect, it } from 'vitest';

import { nameProblem, nameToSend, saveName } from '../name';
import { fakeServer, refused } from './fake-server';

describe('the name', () => {
  it.each([
    'Sam',
    'Mary-Jane',
    "O'Neill",
    'O’Neill',
    'J. R. Smith',
    'Zoë',
    'Siobhán',
    'Δημήτρης',
    'Юлия',
    '李雷',
    'नमस्ते',
    'Player 2',
  ])('takes %s', (name) => {
    expect(nameProblem(name)).toBeNull();
  });

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['a'.repeat(41), 'long'],
    ['Sam!', 'characters'],
    ['Sam\nSmith', 'characters'],
    ['Sam_Smith', 'characters'],
    ['🍺', 'characters'],
    ['...', 'noLetter'],
  ])('refuses %j as %s', (name, problem) => {
    expect(nameProblem(name)).toBe(problem);
  });

  it('counts characters, not code units, and trims both ends', () => {
    expect(nameProblem('李'.repeat(40))).toBeNull();
    expect(nameToSend('  Sam  ')).toBe('Sam');
    expect(nameProblem('  Sam  ')).toBeNull();
  });

  it('sends the trimmed name and reads it back', async () => {
    const server = fakeServer({ 'PUT /v1/me/name': { status: 200, body: { displayName: 'Sam' } } });
    expect(await saveName(server.client, ' Sam ')).toBe('Sam');
    expect(server.calls()).toEqual(['PUT /v1/me/name']);
    expect(server.bodies()).toEqual([{ displayName: 'Sam' }]);
  });

  it('a refused name is an error of its kind', async () => {
    const server = fakeServer({ 'PUT /v1/me/name': refused(400, 'invalid_request') });
    await expect(saveName(server.client, 'Sam')).rejects.toMatchObject({ code: 'invalid_request' });
  });
});
