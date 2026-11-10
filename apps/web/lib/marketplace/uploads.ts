const MAX_PHOTO = 2_000_000;
const MAX_RESUME = 5_000_000;

export function inspectUpload(
  bytes: Buffer,
  mime: string,
  kind: "photo" | "resume",
): { ok: true; ext: string } | { ok: false } {
  if (kind === "resume") {
    const pdf = bytes.length >= 5 && bytes.length <= MAX_RESUME && bytes.subarray(0, 4).toString() === "%PDF";
    if (mime !== "application/pdf" || !pdf) {
      return { ok: false };
    }
    return { ok: true, ext: "pdf" };
  }

  if (bytes.length < 12 || bytes.length > MAX_PHOTO) {
    return { ok: false };
  }
  if (mime === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8) {
    return { ok: true, ext: "jpg" };
  }
  if (mime === "image/png" && bytes.subarray(0, 4).toString("hex") === "89504e47") {
    return { ok: true, ext: "png" };
  }
  if (mime === "image/webp" && bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP") {
    return { ok: true, ext: "webp" };
  }
  return { ok: false };
}

export function resumePdf(name: string) {
  const safe = name.replace(/[^\w .'-]/g, "");
  const stream = `BT /F1 12 Tf 36 120 Td (Resume: ${safe}) Tj ET`;
  return Buffer.from(
    `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 200]/Contents 4 0 R>>endobj
4 0 obj<</Length ${stream.length}>>stream
${stream}
endstream
endobj
trailer<</Size 5/Root 1 0 R>>
%%EOF`,
    "utf8",
  );
}
