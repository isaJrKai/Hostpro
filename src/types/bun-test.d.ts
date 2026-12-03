declare module 'bun:test' {
  type TestCallback = () => void | Promise<void>

  export const test: {
    (name: string, callback: TestCallback): void
    skip(name: string, callback: TestCallback): void
  }

  export function describe(name: string, callback: () => void): void

  type Matcher = {
    toBe(expected: unknown): void
    toEqual(expected: unknown): void
    toMatchObject(expected: object): void
    toHaveLength(expected: number): void
    toContain(expected: unknown): void
    toThrow(expected?: string | RegExp): void
    not: {
      toBe(expected: unknown): void
      toEqual(expected: unknown): void
      toMatchObject(expected: object): void
      toHaveLength(expected: number): void
      toContain(expected: unknown): void
      toThrow(expected?: string | RegExp): void
    }
  }

  export function expect(actual: unknown): Matcher
}
