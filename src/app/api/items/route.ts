import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { rupeesInputToPaise } from "@/lib/format";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const includeInactive = searchParams.get("includeInactive") === "true";

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("items")
      .select("*")
      .order("name", { ascending: true });

    if (!includeInactive) {
      query = query.eq("is_active", true);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ items: data ?? [] });
  } catch (error) {
    console.error("GET /api/items failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to fetch items." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const supabase = getSupabaseAdmin();
    const contentType = request.headers.get("content-type") ?? "";

    let name = "";
    let priceInput: string | number = "";
    let photoFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      name = String(formData.get("name") ?? "").trim();
      priceInput = String(formData.get("price") ?? "").trim();
      const rawFile = formData.get("photo");
      if (rawFile instanceof File && rawFile.size > 0) {
        photoFile = rawFile;
      }
    } else {
      const body = (await request.json()) as { name?: string; price?: string | number };
      name = String(body.name ?? "").trim();
      priceInput = body.price ?? "";
    }

    if (!name) {
      return NextResponse.json({ error: "Item name is required." }, { status: 400 });
    }

    let pricePaise: number;
    try {
      pricePaise = rupeesInputToPaise(priceInput);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid price." },
        { status: 400 }
      );
    }

    let photoUrl: string | null = null;
    let photoPath: string | null = null;

    if (photoFile) {
      const ext = ALLOWED_IMAGE_TYPES[photoFile.type.toLowerCase()];
      if (!ext) {
        return NextResponse.json(
          { error: "Photo must be JPG, PNG, WebP, or GIF." },
          { status: 400 }
        );
      }
      if (photoFile.size > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "Photo must be smaller than 5 MB." },
          { status: 400 }
        );
      }

      const objectPath = `items/${randomUUID()}.${ext}`;
      const arrayBuffer = await photoFile.arrayBuffer();
      const { error: uploadErr } = await supabase.storage
        .from("item-photos")
        .upload(objectPath, Buffer.from(arrayBuffer), {
          contentType: photoFile.type,
          upsert: false,
        });

      if (uploadErr) {
        return NextResponse.json(
          { error: `Photo upload failed: ${uploadErr.message}` },
          { status: 500 }
        );
      }

      const { data: publicUrlData } = supabase.storage
        .from("item-photos")
        .getPublicUrl(objectPath);
      photoUrl = publicUrlData.publicUrl;
      photoPath = objectPath;
    }

    const { data, error } = await supabase
      .from("items")
      .insert({
        name,
        price_paise: pricePaise,
        photo_url: photoUrl,
        photo_path: photoPath,
        is_active: true,
      })
      .select("*")
      .single();

    if (error) {
      if (photoPath) {
        await supabase.storage.from("item-photos").remove([photoPath]);
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ item: data }, { status: 201 });
  } catch (error) {
    console.error("POST /api/items failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create item." },
      { status: 500 }
    );
  }
}
