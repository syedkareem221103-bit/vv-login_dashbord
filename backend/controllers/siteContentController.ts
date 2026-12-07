import type { Request, Response } from "express";
import { DEFAULT_SITE_CONTENT } from "../../shared/types";
import SiteContentModel from "../models/SiteContent";
import { parseSiteContent } from "../services/siteContentValidation";

const publicFields = "-_id -__v -key -createdAt -updatedAt";

export async function getSiteContent(_req: Request, res: Response): Promise<void> {
  const savedContent = await SiteContentModel.findOne({ key: "public" })
    .select(publicFields)
    .lean()
    .exec();

  res.json({
    message: "Site information loaded.",
    siteContent: savedContent ?? DEFAULT_SITE_CONTENT,
  });
}

export async function updateSiteContent(req: Request, res: Response): Promise<void> {
  const siteContentInput = parseSiteContent(req.body);
  if (!siteContentInput) {
    res.status(400).json({ message: "Provide valid About and Contact information." });
    return;
  }

  const siteContent = await SiteContentModel.findOneAndUpdate(
    { key: "public" },
    { $set: siteContentInput, $setOnInsert: { key: "public" } },
    {
      upsert: true,
      returnDocument: "after",
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  )
    .select(publicFields)
    .lean()
    .exec();

  res.json({ message: "About and Contact information updated.", siteContent });
}
