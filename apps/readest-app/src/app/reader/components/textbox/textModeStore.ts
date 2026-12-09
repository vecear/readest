import { create } from 'zustand';

/**
 * Text mode per book: the text box tool of the drawing tools. Shared by the
 * header's Text button and the drawing dock, so both entries show and change
 * the same state. Text mode only counts while the drawing tools are on.
 */
interface TextModeState {
  modes: Record<string, boolean>;
  /** Asks the dock to open the text options, until it has. */
  optionsRequests: Record<string, boolean>;
  setTextMode: (bookKey: string, on: boolean) => void;
  requestOptions: (bookKey: string, on?: boolean) => void;
}

export const useTextModeStore = create<TextModeState>((set) => ({
  modes: {},
  optionsRequests: {},
  setTextMode: (bookKey, on) =>
    set((state) =>
      !!state.modes[bookKey] === on ? state : { modes: { ...state.modes, [bookKey]: on } },
    ),
  requestOptions: (bookKey, on = true) =>
    set((state) =>
      !!state.optionsRequests[bookKey] === on
        ? state
        : { optionsRequests: { ...state.optionsRequests, [bookKey]: on } },
    ),
}));
