import { costFor, perTokenToPerMtok } from "./llm-cost"

describe("costFor", () => {
  it("prefers the cost the provider reported", () => {
    expect(costFor({ inputTokens: 1000, outputTokens: 500, costUsd: 0.0021 }, { input: 3, output: 15 })).toEqual({ costUsd: 0.0021, source: "provider" })
  })

  it("computes from per-1M prices when the provider reports none", () => {
    const result = costFor({ inputTokens: 1000, outputTokens: 500, costUsd: null }, { input: 3, output: 15 })
    expect(result.source).toBe("price")
    expect(result.costUsd).toBeCloseTo(0.0105, 10)
  })

  it("is unknown when a price is missing", () => {
    expect(costFor({ inputTokens: 1000, outputTokens: 500, costUsd: null }, { input: 3, output: null })).toEqual({ costUsd: null, source: null })
  })

  it("is unknown when token counts are missing", () => {
    expect(costFor({ inputTokens: null, outputTokens: null, costUsd: null }, { input: 3, output: 15 })).toEqual({ costUsd: null, source: null })
  })
})

describe("perTokenToPerMtok", () => {
  it("converts a per-token numeric string", () => {
    expect(perTokenToPerMtok("0.000003")).toBeCloseTo(3, 10)
  })

  it("converts a per-token number", () => {
    expect(perTokenToPerMtok(0.000015)).toBeCloseTo(15, 10)
  })

  it("is null for missing or non-numeric values", () => {
    expect(perTokenToPerMtok(undefined)).toBeNull()
    expect(perTokenToPerMtok("free")).toBeNull()
    expect(perTokenToPerMtok(-1)).toBeNull()
  })
})
