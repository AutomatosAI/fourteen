// What can be pressed shows it under a pointer (the iPad standard, T7): put this on a pressable's
// drawn view, with its corner radius, and the system draws its hover over that shape. It draws
// nothing where there is no pointer.

export const POINTER = Object.freeze({ cursor: 'pointer' as const });
