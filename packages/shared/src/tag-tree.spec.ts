import { describe, expect, it } from "vitest"
import { buildForest, descendantsOf, expandWithDescendants, type TagDef } from "./tag-tree.js"

const defs: TagDef[] = [
  { name: "youth", parent: null },
  { name: "teen", parent: "youth" },
  { name: "junior", parent: "teen" },
  { name: "elders", parent: null },
]

describe("tag tree", () => {
  it("finds descendants at every depth, without the tag itself", () => {
    expect(descendantsOf(defs, "youth").sort()).toEqual(["junior", "teen"])
    expect(descendantsOf(defs, "elders")).toEqual([])
  })

  it("expands a scope downwards only", () => {
    expect(expandWithDescendants(defs, ["teen"])).toEqual(new Set(["teen", "junior"]))
    expect(expandWithDescendants(defs, [])).toEqual(new Set())
  })

  it("builds a nested forest with depths", () => {
    const [youth, elders] = buildForest(defs)
    expect(youth.children[0].children[0]).toMatchObject({ name: "junior", depth: 2 })
    expect(elders.children).toEqual([])
  })
})
