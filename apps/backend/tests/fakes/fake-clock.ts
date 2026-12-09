import type { Clock } from "../../src/application/ports/clock.port";

export class FakeClock implements Clock {
  private current: Date;

  constructor(initial: Date = new Date("2026-01-01T00:00:00.000Z")) {
    this.current = initial;
  }

  now(): Date {
    return new Date(this.current);
  }

  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}
