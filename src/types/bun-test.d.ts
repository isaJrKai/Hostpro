declare module 'bun:test' {
  type TestCallback = () => void | Promise<void>

  export const test: {
    (name: string, callback: TestCallback): void
    skip(name: string, callback: TestCallback): void
  }

  export function describe(name: string, callback: () => void): void

  export function expect(actual: unknown): {
    toBe(expected: unknown): void
    toHaveLength(expected: number): void
    not: {
      toBe(expected: unknown): void
      toHaveLength(expected: number): void
      toContain(expected: unknown): void
    }
  }
}
