const UNPRINTABLE = /[\p{Cc}\p{Cf}]/gu;

export const printable = (text: string): string => text.replace(UNPRINTABLE, ' ');
