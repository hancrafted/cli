export type FileRead =
  | { kind: 'text'; text: string }
  | { kind: 'absent'; location: string }
  | { kind: 'unreadable'; location: string };
