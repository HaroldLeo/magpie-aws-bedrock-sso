import assert from "node:assert/strict"
import { test } from "node:test"
import { catalogEntry, geoOf, listModels, modelEntry, runtimeModel } from "../lib/models.mjs"

const creds = { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "example" }

test("discovery follows pages and filters inactive, incompatible, and out-of-region models", async () => {
  const pages = [
    { inferenceProfileSummaries: [{ inferenceProfileId: "us.openai.gpt-6.1-terra", status: "ACTIVE" }, { inferenceProfileId: "us.amazon.nova-2-lite-v1:0", status: "ACTIVE" }], nextToken: "second" },
    { inferenceProfileSummaries: [{ inferenceProfileId: "global.anthropic.claude-opus-5-5", status: "ACTIVE" }, { inferenceProfileId: "eu.openai.gpt-6.1-terra", status: "ACTIVE" }, { inferenceProfileId: "us.openai.gpt-6-sol", status: "INACTIVE" }] },
  ]
  const seen = []
  const list = await listModels(creds, "us-west-2", { metadata: {}, fetchImpl: async (url, options) => {
    seen.push([url.searchParams.get("nextToken"), options.redirect])
    return Response.json(pages.shift())
  } })
  assert.deepEqual(Object.keys(list), ["us.openai.gpt-6.1-terra", "global.anthropic.claude-opus-5-5"])
  assert.deepEqual(seen, [[null, "error"], ["second", "error"]])
})

test("discovery fails instead of returning an incomplete catalog after the page limit", async () => {
  await assert.rejects(listModels(creds, "us-west-2", { metadata: {}, fetchImpl: async () => Response.json({ inferenceProfileSummaries: [{ inferenceProfileId: "us.openai.gpt-6.1-terra", status: "ACTIVE" }], nextToken: "more" }) }), /page limit/)
})

test("every geography prefix strips cleanly from model names and catalog lookups", () => {
  const regions = ["us-west-2", "us-gov-west-1", "ca-central-1", "eu-west-1", "ap-southeast-1", "ap-northeast-1", "ap-southeast-2", "sa-east-1"]
  const prefixes = new Set([...regions.map(geoOf), "jp", "au", "global"])
  const bareCost = { cost: { input: 2.75, output: 16.5 } }
  for (const prefix of prefixes) {
    const suffix = prefix === "global" ? " (global)" : ""
    assert.equal(catalogEntry(`${prefix}.openai.gpt-5.4`, { "openai.gpt-5.4": bareCost }), bareCost, prefix)
    assert.equal(modelEntry(`${prefix}.anthropic.claude-sonnet-5-5`, "us-west-2").name, `Claude Sonnet 5.5${suffix}`, prefix)
    assert.equal(runtimeModel(`${prefix}.openai.gpt-6-sol`, "us-west-2").name, `GPT 6 Sol${suffix}`, prefix)
  }
})
