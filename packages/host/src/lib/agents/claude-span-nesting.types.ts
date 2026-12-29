interface AttributeValue {
  readonly stringValue?: string;
}

export interface Attribute {
  readonly key: string;
  readonly value?: AttributeValue;
}

export interface Span {
  readonly name: string;
  readonly traceId: string;
  readonly parentSpanId?: string;
  readonly attributes?: readonly Attribute[];
  readonly events?: readonly { readonly name: string }[];
}

export interface LogRecord {
  readonly body?: AttributeValue;
  readonly attributes?: readonly Attribute[];
}

export interface Nesting {
  readonly interactions: readonly {
    readonly traceId: string;
    readonly parentSpanId: string | undefined;
    readonly parentSource: string | undefined;
  }[];
  readonly outsideRunTrace: readonly Span[];
}
