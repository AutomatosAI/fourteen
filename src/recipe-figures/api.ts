// The one call for a recipe's figure (docs/api.md), through the one client. The body holds how many
// the recipe serves and its foods' numbers and grams, and nothing else.

import type { ApiClient } from '../api/client';
import type { FigureAsk } from './figures';
import { figureRoutes } from './routes';
import { FigureAnswerSchema, type Figure } from './schemas';

export function askFigure(client: ApiClient, ask: FigureAsk): Promise<Figure | null> {
  return client
    .request(figureRoutes.figure, {
      body: { serves: ask.serves, foods: ask.foods },
      schema: FigureAnswerSchema,
    })
    .then((answer) => answer.figure);
}
