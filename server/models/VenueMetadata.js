import mongoose from 'mongoose';

export const VENUE_CATEGORIES = ['restaurant', 'activity', 'attraction', 'lodging'];

const venueMetadataSchema = new mongoose.Schema(
  {
    venueCode: { type: String, required: true, unique: true, trim: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    destination: { type: String, required: true, trim: true, index: true },
    category: { type: String, enum: VENUE_CATEGORIES, required: true, index: true },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    pricePerPersonCents: { type: Number, required: true, min: 0, index: true },
    dietaryTags: { type: [String], default: [], index: true },
    openingTime: { type: String, required: true, match: /^([01]\d|2[0-3]):([0-5]\d)$/ },
    closingTime: { type: String, required: true, match: /^([01]\d|2[0-3]):([0-5]\d)$/ },
    coordinates: {
      lat: { type: Number, required: true, min: -90, max: 90 },
      lng: { type: Number, required: true, min: -180, max: 180 },
    },
    rating: { type: Number, required: true, min: 0, max: 5 },
    popularityScore: { type: Number, default: 80, min: 0, max: 100 },
    neighborhood: { type: String, default: '', trim: true },
    transitNotes: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

venueMetadataSchema.index({ destination: 1, category: 1, pricePerPersonCents: 1 });

export const VenueMetadata =
  mongoose.models.VenueMetadata || mongoose.model('VenueMetadata', venueMetadataSchema);
