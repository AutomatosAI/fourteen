// Settings → Delete all my data (routes.deleteAll: /me/settings/delete-all,
// src/navigation/routes.ts). The screen only wires; it is src/erase/DeleteAllScreen.tsx.
import { DeleteAllScreen } from '../../../../../src/erase/DeleteAllScreen';

export default function DeleteAll() {
  return <DeleteAllScreen />;
}
