const HIDDEN = /[^\P{Cc}\n\t]|[\p{Cf}\p{Default_Ignorable_Code_Point}\u2800\u2028\u2029]/gu;

export const visibleText = (text: string): string => text.replaceAll('\r\n', '\n').replace(HIDDEN, ' ');
