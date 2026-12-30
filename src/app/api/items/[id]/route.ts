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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();

    const { data: existing, error: fetchErr } = await supabase
      .from("items")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }
    if (!existing) {
      return NextResponse.json({ error: "Item not found." }, { status: 404 });
    }

    const contentType = request.headers.get("content-type") ?? "";
    const updates: Record<string, unknown> = {};
    let newPhotoFile: File | null = null;
    let removePhoto = false;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      if (formData.has("name")) {
        const name = String(formData.get("name") ?? "").trim();
        if (!name) {
          return NextResponse.json({ error: "Item name cannot be empty." }, { status: 400 });
        }
        updates.name = name;
      }
      if (formData.has("price")) {
        updates.price_paise = rupeesInputToPaise(String(formData.get("price") ?? ""));
      }
      if (formData.get("removePhoto") === "true") {
        removePhoto = true;
      }
      const rawFile = formData.get("photo");
      if (rawFile instanceof File && rawFile.size > 0) {
        newPhotoFile = rawFile;
      }
    } else {
      const body = (await request.json()) as {
        name?: string;
        price?: string | number;
        is_active?: boolean;
        removePhoto?: boolean;
      };
      if (body.name !== undefined) {
        const name = body.name.trim();
        if (!name) {
          return NextResponse.json({ error: "Item name cannot be empty." }, { status: 400 });
        }
        updates.name = name;
      }
      if (body.price !== undefined) {
        updates.price_paise = rupeesInputToPaise(body.price);
      }
      if (body.is_active !== undefined) {
        updates.is_active = Boolean(body.is_active);
      }
      if (body.removePhoto) {
        removePhoto = true;
      }
    }

    let uploadedPath: string | null = null;
    const oldPhotoPath = existing.photo_path as string | null;

    if (newPhotoFile) {
      const ext = ALLOWED_IMAGE_TYPES[newPhotoFile.type.toLowerCase()];
      if (!ext) {
        return NextResponse.json(
          { error: "Photo must be JPG, PNG, WebP, or GIF." },
          { status: 400 }
        );
      }
      if (newPhotoFile.size > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "Photo must be smaller than 5 MB." },
          { status: 400 }
        );
      }

      uploadedPath = `items/${randomUUID()}.${ext}`;
      const arrayBuffer = await newPhotoFile.arrayBuffer();
      const { error: uploadErr } = await supabase.storage
        .from("item-photos")
        .upload(uploadedPath, Buffer.from(arrayBuffer), {
          contentType: newPhotoFile.type,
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
        .getPublicUrl(uploadedPath);
      updates.photo_url = publicUrlData.publicUrl;
      updates.photo_path = uploadedPath;
    } else if (removePhoto) {
      updates.photo_url = null;
      updates.photo_path = null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ item: existing });
    }

    const { data: updated, error: updateErr } = await supabase
      .from("items")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (updateErr) {
      if (uploadedPath) {
        await supabase.storage.from("item-photos").remove([uploadedPath]);
      }
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    if ((uploadedPath || removePhoto) && oldPhotoPath) {
      await supabase.storage.from("item-photos").remove([oldPhotoPath]);
    }

    return NextResponse.json({ item: updated });
  } catch (error) {
    console.error("PATCH /api/items/[id] failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update item." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();

    const { data: existing, error: fetchErr } = await supabase
      .from("items")
      .select("id, photo_path")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }
    if (!existing) {
      return NextResponse.json({ error: "Item not found." }, { status: 404 });
    }

    const { error: deleteErr } = await supabase.from("items").delete().eq("id", id);
    if (deleteErr) {
      return NextResponse.json({ error: deleteErr.message }, { status: 500 });
    }

    if (existing.photo_path) {
      await supabase.storage.from("item-photos").remove([existing.photo_path as string]);
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error("DELETE /api/items/[id] failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to delete item." },
      { status: 500 }
    );
  }
}
