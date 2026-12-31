import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { deliverableFolder, evidenceFolder, fileKey, isDocument, isInFolder, portfolioFolder, stagingKey, testVideoFolder } from "../src/lib/upload-input.ts";

test("a key belongs only to the folder it was uploaded to", () => {
  const [contract, deliverable, upload] = [randomUUID(), randomUUID(), randomUUID()];
  const folder = deliverableFolder(contract, deliverable);
  const key = fileKey(folder, upload);
  assert.equal(key, `onset/contracts/${contract}/deliverables/${deliverable}/${upload}`);
  assert.ok(isInFolder(key, folder));
  for (const [other, where] of [
    [key, deliverableFolder(randomUUID(), deliverable)], [key, deliverableFolder(contract, randomUUID())],
    [key, evidenceFolder(contract)], [stagingKey(folder, upload), folder], [key + "/other", folder],
    [`onset/${folder}/../${upload}`, folder], ["video", folder], ["", folder],
  ]) assert.equal(isInFolder(other, where), false, other);

  const creator = randomUUID();
  const portfolio = portfolioFolder(creator);
  const portfolioKey = fileKey(portfolio, upload);
  assert.equal(portfolioKey, `onset/creators/${creator}/portfolio/${upload}`);
  assert.ok(isInFolder(portfolioKey, portfolio));
  assert.equal(isInFolder(portfolioKey, portfolioFolder(randomUUID())), false);
  assert.equal(isInFolder(fileKey(evidenceFolder(contract), upload), portfolio), false);
  assert.equal(isInFolder(portfolioKey, testVideoFolder(creator)), false, "a portfolio video is not a test video");
});

test("a document must start like its declared type", () => {
  const samples = {
    "image/png": Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"),
    "image/jpeg": Buffer.from("ffd8ffe000104a464946", "hex"),
    "image/webp": Buffer.concat([Buffer.from("RIFF"), Buffer.from("0a0d0a00", "hex"), Buffer.from("WEBPVP8 ")]),
    "application/pdf": Buffer.from("%PDF-1.7\n"),
  };
  for (const type of Object.keys(samples)) {
    for (const [actual, data] of Object.entries(samples)) assert.equal(isDocument(data, type), actual === type, `${actual} as ${type}`);
    assert.equal(isDocument(Buffer.from("<svg onload=alert(1)>"), type), false);
  }
});
