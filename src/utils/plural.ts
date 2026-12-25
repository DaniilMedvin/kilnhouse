export function plural(n: number, one: string, few: string, many: string) {
  const tens = n % 100
  if (tens > 10 && tens < 20) return many
  const last = n % 10
  return last === 1 ? one : last > 1 && last < 5 ? few : many
}
