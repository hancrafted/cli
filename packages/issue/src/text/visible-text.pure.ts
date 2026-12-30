const INVISIBLE = /(?!\s)[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/gu;

export const collapsed = (text: string): string => text.replace(/\s+/g, ' ').trim();

export const visibleText = (text: string): string => collapsed(text.replace(INVISIBLE, ''));
