// Runs each time the icon is clicked. The first click adds the overlay, later clicks toggle it.
import { Overlay } from './overlay';

const holder = globalThis as unknown as { monetCursor?: Overlay };
if (holder.monetCursor) holder.monetCursor.toggle();
else holder.monetCursor = new Overlay();
