export interface DemoState {
  selected: number;
  open: boolean;
  confirmed: boolean;
}

export const initialState: DemoState = {
  selected: 2,
  open: false,
  confirmed: false,
};

export function selectSlot(selected: number): DemoState {
  return {
    selected: Math.max(1, Math.min(6, selected)),
    open: false,
    confirmed: false,
  };
}
