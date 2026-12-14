export interface TextLayout {
  readonly byteOrderMark: boolean;
  readonly lineEnding: '\n' | '\r\n';
}

export interface LaidOut {
  readonly layout: TextLayout;
  readonly body: string;
}
