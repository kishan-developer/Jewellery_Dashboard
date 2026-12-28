type DescriptionBlock =
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "bullets"; items: { keyLabel?: string; valueText: string }[] };

function parseDescriptionBlocks(raw: string): DescriptionBlock[] {
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const rawParagraphs = normalized
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const blocks: DescriptionBlock[] = [];

  for (let pIdx = 0; pIdx < rawParagraphs.length; pIdx += 1) {
    const lines = rawParagraphs[pIdx]
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    let textLines: string[] = [];
    let bulletLines: string[] = [];

    const flushText = () => {
      if (textLines.length === 0) return;
      const joined = textLines.join("\n");
      const isSingleLine = textLines.length === 1;
      const looksLikeHeading =
        isSingleLine &&
        (joined.endsWith(":") ||
          (pIdx === 0 && rawParagraphs.length > 1 && joined.length <= 120 && !joined.endsWith(".")));
      blocks.push({ kind: looksLikeHeading ? "heading" : "paragraph", text: joined });
      textLines = [];
    };

    const flushBullets = () => {
      if (bulletLines.length === 0) return;
      blocks.push({
        kind: "bullets",
        items: bulletLines.map((line) => {
          const clean = line.replace(/^[-•*]\s+/, "").trim();
          const kv = clean.match(/^([^:]{1,45}):\s*(.+)$/);
          if (kv) {
            return { keyLabel: kv[1].trim(), valueText: kv[2].trim() };
          }
          return { valueText: clean };
        }),
      });
      bulletLines = [];
    };

    for (const line of lines) {
      if (/^[-•*]\s+/.test(line)) {
        flushText();
        bulletLines.push(line);
      } else {
        flushBullets();
        textLines.push(line);
      }
    }
    flushText();
    flushBullets();
  }

  return blocks;
}

export function FormattedProductDescription({
  description,
  className = "",
}: {
  description?: string;
  className?: string;
}) {
  const blocks = parseDescriptionBlocks(description ?? "");
  if (blocks.length === 0) return null;

  return (
    <div className={`space-y-3.5 ${className}`}>
      {blocks.map((block, idx) => {
        if (block.kind === "heading") {
          return (
            <h3 key={idx} className="text-sm font-semibold tracking-wide text-ink">
              {block.text}
            </h3>
          );
        }

        if (block.kind === "bullets") {
          return (
            <ul
              key={idx}
              className="space-y-1.5 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] px-4 py-3 text-sm text-muted"
            >
              {block.items.map((item, bIdx) => (
                <li key={bIdx} className="flex items-start gap-2.5 leading-6">
                  <span
                    aria-hidden="true"
                    className="mt-2.5 h-1.5 w-1.5 shrink-0 rotate-45 bg-[#D4AF37]"
                  />
                  <span>
                    {item.keyLabel ? (
                      <>
                        <strong className="font-semibold text-ink">{item.keyLabel}:</strong>{" "}
                        <span>{item.valueText}</span>
                      </>
                    ) : (
                      item.valueText
                    )}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={idx} className="whitespace-pre-line text-sm leading-7 text-muted">
            {block.text}
          </p>
        );
      })}
    </div>
  );
}
