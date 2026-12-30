import { printable } from '../command/printable.pure.ts';

export const tableCell = (text: string): string => printable(text).replaceAll('\\', '\\\\').replaceAll('|', '\\|');
