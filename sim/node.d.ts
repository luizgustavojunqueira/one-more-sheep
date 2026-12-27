// The little of Node that the simulator uses, so that it is type-checked without another dependency.
declare const process: { argv: string[] }
declare module 'node:fs' {
  export function readFileSync(path: string | URL, encoding: 'utf8'): string
  export function readdirSync(path: string | URL): string[]
}
