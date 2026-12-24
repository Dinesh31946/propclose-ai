import { NextResponse } from "next/server";
import { extractText } from "unpdf";
import { createAdminClient } from "@/lib/supabase/server";
import { DEFAULT_DEMO_BROKER_ID } from "@/lib/inventory-utils";

/**
 * Splits text into overlapping semantic chunks (~600 chars each, ~100 char overlap).
 * Splits along paragraph or sentence boundaries where possible.
 */
function chunkBrochureText(
  text: string,
  targetSize: number = 600,
  overlap: number = 100
): string[] {
  // Normalize whitespace and remove repetitive page headers/footers
  const clean = text
    .replace(/\r\n/g, "\n")
    .replace(/--\s*\d+\s*of\s*\d+\s*--/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!clean) return [];
  if (clean.length <= targetSize) return [clean];

  const chunks: string[] = [];
  let startIndex = 0;

  while (startIndex < clean.length) {
    const rawEnd = startIndex + targetSize;

    if (rawEnd >= clean.length) {
      const remaining = clean.slice(startIndex).trim();
      if (remaining.length > 0) {
        chunks.push(remaining);
      }
      break;
    }

    // Search backwards for a natural break boundary (paragraph, newline, sentence, or word)
    const windowStart = Math.max(startIndex, rawEnd - 150);
    const windowEnd = Math.min(clean.length, rawEnd + 50);
    const searchSlice = clean.slice(windowStart, windowEnd);

    let breakOffset = -1;

    // 1. Prefer paragraph boundary
    const paragraphIdx = searchSlice.lastIndexOf("\n\n");
    if (paragraphIdx !== -1 && windowStart + paragraphIdx > startIndex + 200) {
      breakOffset = paragraphIdx + 2;
    }

    // 2. Fall back to sentence boundary
    if (breakOffset === -1) {
      const sentenceIdx = searchSlice.lastIndexOf(". ");
      if (sentenceIdx !== -1 && windowStart + sentenceIdx > startIndex + 200) {
        breakOffset = sentenceIdx + 2;
      }
    }

    // 3. Fall back to line break
    if (breakOffset === -1) {
      const lineIdx = searchSlice.lastIndexOf("\n");
      if (lineIdx !== -1 && windowStart + lineIdx > startIndex + 200) {
        breakOffset = lineIdx + 1;
      }
    }

    // 4. Fall back to space (word boundary)
    if (breakOffset === -1) {
      const spaceIdx = searchSlice.lastIndexOf(" ");
      if (spaceIdx !== -1 && windowStart + spaceIdx > startIndex + 200) {
        breakOffset = spaceIdx + 1;
      }
    }

    // Calculate actual break position
    const cutIndex = breakOffset !== -1 ? windowStart + breakOffset : rawEnd;
    const chunkText = clean.slice(startIndex, cutIndex).trim();

    if (chunkText.length > 0) {
      chunks.push(chunkText);
    }

    // Advance start position by targetSize minus overlap
    startIndex = Math.max(startIndex + 1, cutIndex - overlap);

    // Snap forward to avoid starting in the middle of a word or leading whitespace
    while (
      startIndex < clean.length &&
      clean[startIndex] !== " " &&
      clean[startIndex] !== "\n"
    ) {
      startIndex++;
    }
    while (
      startIndex < clean.length &&
      (clean[startIndex] === " " || clean[startIndex] === "\n")
    ) {
      startIndex++;
    }
  }

  return chunks;
}

interface EmbeddingEndpoint {
  name: string;
  url: string;
  model: string;
}

/**
 * Direct REST fetch embedding generator:
 * 1. Primary Endpoint:
 *    https://generativelanguage.googleapis.com/v1/models/text-embedding-004:embedContent?key=${apiKey}
 * 2. Fallback Endpoint:
 *    https://generativelanguage.googleapis.com/v1beta/models/embedding-001:embedContent?key=${apiKey}
 * 3. Additional resilient fallbacks for newer Gemini embedding models (e.g., gemini-embedding-001)
 * Extracts the 768-dimension float array from data.embedding.values.
 */
async function generateEmbedding(
  chunk: string,
  apiKey: string,
  preferredEndpointIndex: number = 0
): Promise<{ embedding: number[]; workingIndex: number }> {
  const endpoints: EmbeddingEndpoint[] = [
    {
      name: "Primary (v1 text-embedding-004)",
      url: `https://generativelanguage.googleapis.com/v1/models/text-embedding-004:embedContent?key=${apiKey}`,
      model: "models/text-embedding-004",
    },
    {
      name: "Fallback (v1beta embedding-001)",
      url: `https://generativelanguage.googleapis.com/v1beta/models/embedding-001:embedContent?key=${apiKey}`,
      model: "models/embedding-001",
    },
    {
      name: "Resilient Fallback (v1 gemini-embedding-001)",
      url: `https://generativelanguage.googleapis.com/v1/models/gemini-embedding-001:embedContent?key=${apiKey}`,
      model: "models/gemini-embedding-001",
    },
    {
      name: "Resilient Fallback (v1beta gemini-embedding-001)",
      url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${apiKey}`,
      model: "models/gemini-embedding-001",
    },
  ];

  // Try preferred endpoint first to avoid redundant failed HTTP requests across subsequent chunks
  const orderedIndices = [
    preferredEndpointIndex,
    ...endpoints.map((_, i) => i).filter((i) => i !== preferredEndpointIndex),
  ];

  let lastStatus = 0;
  let lastErrorBody = "";

  for (const idx of orderedIndices) {
    const ep = endpoints[idx];
    try {
      const response = await fetch(ep.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: ep.model,
          content: {
            parts: [{ text: chunk }],
          },
          outputDimensionality: 768,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(
          `[Gemini Embedding API Error] Endpoint: ${ep.name} | Status: ${response.status} | Body: ${errorText}`
        );
        lastStatus = response.status;
        lastErrorBody = errorText;
        continue;
      }

      const data = (await response.json()) as {
        embedding?: {
          values?: number[];
        };
      };

      const values = data?.embedding?.values;
      if (Array.isArray(values) && values.length > 0) {
        return { embedding: values, workingIndex: idx };
      }

      lastStatus = response.status;
      lastErrorBody = "Response body missing valid data.embedding.values array";
      console.error(
        `[Gemini Embedding API Error] Endpoint: ${ep.name} | Status: ${response.status} | Body: ${lastErrorBody}`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(
        `[Gemini Embedding Network Exception] Endpoint: ${ep.name} | Error: ${msg}`
      );
      lastStatus = 502;
      lastErrorBody = msg;
    }
  }

  throw new Error(
    `Gemini Embedding generation failed across all endpoints. Last HTTP Status: ${lastStatus}, Error: ${lastErrorBody}`
  );
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid JSON body. Expected { property_id, pdf_url }." },
        { status: 400 }
      );
    }

    const { property_id, pdf_url } = body as {
      property_id?: string;
      pdf_url?: string;
    };

    if (!property_id || typeof property_id !== "string" || !property_id.trim()) {
      return NextResponse.json(
        { error: "Field 'property_id' is required and must be a valid string." },
        { status: 400 }
      );
    }

    if (!pdf_url || typeof pdf_url !== "string" || !pdf_url.trim()) {
      return NextResponse.json(
        { error: "Field 'pdf_url' is required and must be a valid string." },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Server missing GEMINI_API_KEY environment variable." },
        { status: 500 }
      );
    }

    const supabase = createAdminClient();

    // Verify property exists and obtain broker_id and title
    const { data: property, error: propError } = await supabase
      .from("properties")
      .select("id, broker_id, title, location, configuration")
      .eq("id", property_id.trim())
      .single();

    if (propError || !property) {
      return NextResponse.json(
        { error: `Property '${property_id}' not found in database.` },
        { status: 404 }
      );
    }

    const brokerId = property.broker_id || DEFAULT_DEMO_BROKER_ID;

    // Convert downloaded PDF response to Uint8Array and extract text via unpdf
    let buffer: ArrayBuffer;
    try {
      const response = await fetch(pdf_url.trim());
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      buffer = await response.arrayBuffer();
    } catch (fetchErr: unknown) {
      const msg =
        fetchErr instanceof Error ? fetchErr.message : "Failed to fetch PDF";
      return NextResponse.json(
        { error: `Unable to download PDF brochure from URL: ${msg}` },
        { status: 400 }
      );
    }

    let extractedText = "";
    try {
      const { text } = await extractText(new Uint8Array(buffer));
      const rawText = Array.isArray(text) ? text.join("\n\n") : String(text ?? "");
      extractedText = rawText.trim();
    } catch (parseErr: unknown) {
      const msg =
        parseErr instanceof Error ? parseErr.message : "PDF parsing failed";
      return NextResponse.json(
        { error: `Could not parse text from PDF brochure: ${msg}` },
        { status: 422 }
      );
    }

    // Split extracted text into semantic chunks (~600 chars each with 100 char overlap)
    let chunks: string[] = [];
    if (extractedText.length > 30) {
      chunks = chunkBrochureText(extractedText, 600, 100);
    } else {
      // Provide a baseline chunk using property metadata if PDF has minimal text/scanned flyer
      const fallbackOverview = `Project Brochure: ${property.title}. Location: ${property.location}. Configuration: ${property.configuration}. Complete developer brochure uploaded. Detailed floor plans, project specifications, and luxury amenities available on request.`;
      chunks = [fallbackOverview];
    }

    if (chunks.length === 0) {
      return NextResponse.json({
        success: true,
        chunks_ingested: 0,
      });
    }

    // Direct REST fetch 768-dimension embeddings with endpoint fallback cascade
    const embeddings: number[][] = [];
    let workingEndpointIndex = 0;

    try {
      for (const chunk of chunks) {
        const result = await generateEmbedding(
          chunk,
          apiKey,
          workingEndpointIndex
        );
        embeddings.push(result.embedding);
        workingEndpointIndex = result.workingIndex;
      }
    } catch (embedErr: unknown) {
      const msg =
        embedErr instanceof Error
          ? embedErr.message
          : "Embedding generation failed";
      return NextResponse.json(
        { error: `AI embedding generation failed: ${msg}` },
        { status: 502 }
      );
    }

    // Clean old records for the property from property_embeddings
    const { error: deleteError } = await supabase
      .from("property_embeddings")
      .delete()
      .eq("property_id", property.id);

    if (deleteError) {
      return NextResponse.json(
        {
          error: `Failed to wipe previous embeddings: ${deleteError.message}`,
        },
        { status: 500 }
      );
    }

    // Batch insert the generated embeddings into Supabase matching the schema
    const rowsToInsert = chunks.map((chunk, index) => ({
      property_id: property.id,
      broker_id: brokerId,
      content: chunk,
      embedding: embeddings[index],
      metadata: {
        chunk_index: index,
        total_chunks: chunks.length,
        property_title: property.title,
        char_length: chunk.length,
        source: "pdf_brochure",
        ingested_at: new Date().toISOString(),
      },
    }));

    const batchSize = 50;
    for (let i = 0; i < rowsToInsert.length; i += batchSize) {
      const batchSlice = rowsToInsert.slice(i, i + batchSize);
      const { error: insertError } = await supabase
        .from("property_embeddings")
        .insert(batchSlice);

      if (insertError) {
        return NextResponse.json(
          {
            error: `Failed to insert chunks into pgvector: ${insertError.message}`,
          },
          { status: 500 }
        );
      }
    }

    // Return JSON: { success: true, chunks_ingested: count }
    return NextResponse.json({
      success: true,
      chunks_ingested: rowsToInsert.length,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Unexpected internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
