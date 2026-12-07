import mongoose, { Schema } from "mongoose";
import { DEFAULT_SITE_CONTENT, type SiteContent as SiteContentData } from "../../shared/types";

interface ISiteContent extends SiteContentData {
  key: string;
  createdAt: Date;
  updatedAt: Date;
}

const siteContentSchema = new Schema<ISiteContent>(
  {
    key: { type: String, required: true, unique: true, default: "public" },
    aboutTitle: { type: String, default: DEFAULT_SITE_CONTENT.aboutTitle },
    aboutIntro: { type: String, default: DEFAULT_SITE_CONTENT.aboutIntro },
    aboutDescription: { type: String, default: DEFAULT_SITE_CONTENT.aboutDescription },
    howToUse: { type: [String], default: [...DEFAULT_SITE_CONTENT.howToUse] },
    contactMessage: { type: String, default: DEFAULT_SITE_CONTENT.contactMessage },
    contactPhone: { type: String, default: DEFAULT_SITE_CONTENT.contactPhone },
    contactEmail: { type: String, default: DEFAULT_SITE_CONTENT.contactEmail },
    contactAddress: { type: String, default: DEFAULT_SITE_CONTENT.contactAddress },
    contactHours: { type: String, default: DEFAULT_SITE_CONTENT.contactHours },
  },
  { timestamps: true }
);

const SiteContentModel = mongoose.model<ISiteContent>("SiteContent", siteContentSchema);

export default SiteContentModel;
