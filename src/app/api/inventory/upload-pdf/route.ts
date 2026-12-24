import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const propertyId = formData.get("propertyId") as string | null;

    if (!file || !propertyId) {
      return NextResponse.json(
        { error: "Both 'file' and 'propertyId' are required in form data." },
        { status: 400 }
      );
    }

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json(
        { error: "Only PDF files are supported for property brochures." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    // Check if brochures bucket exists, create if missing
    const { data: buckets } = await supabase.storage.listBuckets();
    if (!buckets?.some((b) => b.name === "brochures")) {
      await supabase.storage.createBucket("brochures", {
        public: true,
        fileSizeLimit: 52428800, // 50MB
        allowedMimeTypes: ["application/pdf"],
      });
    }

    // Generate safe storage path
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
    const storagePath = `properties/${propertyId}/${Date.now()}-${sanitizedName}`;

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    // Upload to Supabase Storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from("brochures")
      .upload(storagePath, fileBuffer, {
        contentType: "application/pdf",
        upsert: true,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: `Storage upload failed: ${uploadError.message}` },
        { status: 500 }
      );
    }

    // Retrieve public URL
    const {
      data: { publicUrl },
    } = supabase.storage.from("brochures").getPublicUrl(uploadData.path);

    // Update property row with the new PDF URL
    const { data: property, error: updateError } = await supabase
      .from("properties")
      .update({ pdf_brochure_url: publicUrl })
      .eq("id", propertyId)
      .select()
      .single();

    if (updateError) {
      return NextResponse.json(
        { error: `Failed to update property record: ${updateError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      publicUrl,
      property,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

